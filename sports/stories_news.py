"""BFS news explainers: when a real-world story builds around a player (several reports from more than one outlet in a few days),
BFS writes it up in depth: what's been reported, in order, each line credited and linked to the outlet that published it; what's
confirmed and what is still report or speculation; who the player is this season, from BFS's own numbers; what it means for his
team (including how they've done in games he missed); the fantasy fallout; and what we don't know yet. The piece keeps its link
and updates as new reports come in.

Nothing is invented: the timeline is the outlets' own headlines, quoted and credited, and every number is BFS's. BFS doesn't
characterize a player's state of mind or speculate beyond the reports, and it leaves gossip and legal stories out entirely
(sports/news_multi.py filters them before they reach the archive).
"""
import os, re, json, datetime
import pandas as pd
from .stories_deep import surname, to_now

OUT = os.environ.get("BFS_OUT", "data")
LEAGUE = {"nfl": "NFL", "nba": "NBA", "nhl": "NHL", "mlb": "MLB", "ncaam": "college basketball", "ncaaf": "college football"}
TOPICS = [   # (topic, pattern over the cluster's headlines), first match wins
    ("retirement", re.compile(r"\bretir\w*|walk(?:s|ing)? away|clos\w* (?:a|the) chapter|hang(?:s|ing)? (?:it|them) up|step(?:s|ping)? away from (?:the game|football|basketball|hockey|baseball)", re.I)),
    ("trade", re.compile(r"\btrad(?:e|ed|es|ing)\b|trade (?:request|rumou?rs?|talks?|market|block|deadline)|\bdeal\b.*\bto\b|swap|acquir\w*", re.I)),
    ("dispute", re.compile(r"\b(?:won't|will not|refuses to|never) play (?:for|again)|\bdone with\b|wants? out\b|trade request|requests? (?:a )?trade|not (?:with|at) the team|sent home|benched for", re.I)),
    ("suspension", re.compile(r"\bsuspend\w*|suspension|banned|disciplin\w*", re.I)),
    ("discipline", re.compile(r"\bfined?\b|\bfines\b|stripped|forfeit\w*|guilty|circumvent\w*|investigat\w*|violat\w*|penalt(?:y|ies)|penalized|tamper\w*|sanction\w*", re.I)),
    ("contract", re.compile(r"\bcontract|extension|re-?sign\w*|\bsigns?\b|free agen\w*|holdout|hold out|salary|max deal", re.I)),
    ("injury", re.compile(r"\binjur\w*|surgery|torn|tear|sprain|strain|fracture|concussion|\bir\b|injured reserve|ruled out|out for (?:the )?season|day-to-day|mri|ankle|knee|hamstring", re.I)),
    ("return", re.compile(r"\breturn\w*|activated|back at practice|reports to|cleared", re.I)),
]
SPEC = re.compile(r"\?|\b(could|might|may|reportedly|rumou?r\w*|expected to|likely|unlikely|possible|possibly|chance|suggests?|considering|weighing|appears?|seemingly|cryptic|hint\w*|speculat\w*|what we know|outlook|eyes?|monitor\w*|no telling)\b", re.I)
FIRM = re.compile(r"\b(announces?|announced|confirms?|confirmed|officially|placed on|signs|signed|traded to|has been traded|acquires|acquired|released|waived|suspended for|ruled out|activated|named|fined|stripped of|found guilty|guilty of|penalized|forfeits?)\b", re.I)

_NOT = r"(?!s?\W*(?:request|rumou?rs?|talks?|market|block|deadline|demand|speculation|buzz|interest|value|chips?|candidates?|targets?|bait|offers?|proposals?|ideas?|packages?|destinations?|machine|scenarios?|kicker))"
_MAYBE = re.compile(r"\b(could|may|might|should|would|if|wants?|asks?|asked|hop(?:es|ing)|to be|not|won't|never|near|close to|likely|mock|potential|possible|proposed|blockbuster idea)\b", re.I)
SAID = r"(?:traded to|(?:has been|was|been|gets?|got|is) traded|trade grades?|acquire[sd]?|trade (?:is )?(?:official|completed|finalized))"
AFTER = r"(?:before|after|since|following|post|by|his)\b[^.?!;:]{0,28}?\btrade\b" + _NOT


def trade_done(heads, sur):
    """the headlines that report the trade as finished, or look back on it. One plain report is enough; a passing mention
    (\"after the Gordon trade\") needs a second one, because a headline can be loose"""
    H = [h for h in heads if re.search(rf"\b{re.escape(sur)}\b", h["h"], re.I)]; ok = lambda h, m: m and not _MAYBE.search(h["h"][max(0, m.start() - 34):m.start()])
    a = [h for h in H if ok(h, re.search(rf"\b{SAID}\b", h["h"], re.I))]; b = [h for h in H if h not in a and ok(h, re.search(rf"\b{AFTER}", h["h"], re.I))]
    return a + b if a or len(b) >= 2 else []


# how the process works, for the reader who doesn't know (checked against the NFL's collective bargaining agreement and league rules)
LEARN = {
    ("nfl", "retirement"): ("How retiring works in the NFL", [
        "A player under contract who retires is usually placed on his team's **reserve/retired list**. That opens his roster spot, but the team keeps his rights: if he decides to come back, he has to be reinstated by the league and returns to that team unless it releases or trades him.",
        "Under the collective bargaining agreement, a player who voluntarily retires can be required to pay back the part of his signing bonus he hadn't earned yet, and teams have done it (the Lions did with Barry Sanders and Calvin Johnson). Whether a team actually asks is up to the team.",
        "Until the team makes a roster move, a social media post doesn't change anything official: the player is still on the roster and still under contract."]),
    ("*", "trade"): ("How a trade becomes official", [
        "Talks and rumors are just that until both teams agree, the players involved pass their physicals and the league approves the deal. Only then do the teams announce it.",
        "Plenty of reported talks never turn into a trade, so a report that two teams are \u201cdiscussing\u201d a player means far less than a report that a deal is done."]),
    ("nfl", "injury"): ("How NFL injury designations work", [
        "Each week teams list players as **out** (won't play), **doubtful** (unlikely to play) or **questionable** (uncertain). Practice reports (did not practice, limited, full) during the week are the best early signal.",
        "A player put on **injured reserve** has to miss at least four games. Teams can bring a limited number of players back from it each season."]),
    ("*", "coach"): ("What usually happens after a coaching change", [
        "Teams almost always change coaches after a bad run, and bad runs tend to end on their own: some of the bounce a new coach gets is regression to the mean, which studies of midseason firings in several sports have found again and again.",
        "An interim coach rarely changes the roster, so the best guide to the rest of the season is still how good the players are: the team's point differential and BFS Power say more than the record."]),
    ("nba", "discipline"): ("How the NBA punishes teams", [
        "The collective bargaining agreement bars teams from side deals that get around the salary cap, and from tampering with players under contract elsewhere. When the league finds a violation, the commissioner can fine the team, take away draft picks and void contracts.",
        "The best-known cap case: in 2000 the league voided Joe Smith's secret agreement with the Timberwolves, fined them $3.5 million and took away five first-round picks (two were later given back)."]),
    ("*", "discipline"): ("How league rulings work", [
        "A league investigation ends with a ruling from the commissioner's office: fines, lost draft picks, suspensions or voided contracts. It's official when the league announces it; teams can sometimes ask for a review, but rulings are rarely changed."]),
    ("nfl", "suspension"): ("How NFL suspensions work", [
        "The league announces a suspension and its length; a suspended player can't practice or play and isn't paid for the games he misses. Players can appeal, which can shorten or delay it."]),
}


# where the word that counts comes from, by league
OFFICIAL = {"nfl": "The team's injury report before each game is the one that counts.",
            "nba": "The league's official injury report, which teams have to update before every game, is the one that counts.",
            "nhl": "NHL teams say little about injuries, often no more than \u201cupper body\u201d or \u201clower body,\u201d so the lineup on game day is the real answer.",
            "mlb": "In baseball the injured list is what counts: a hitter who goes on it misses at least 10 days, a pitcher at least 15."}


INJ = {"ir": "injured reserve", "pup": "physically unable to perform", "il": "injured list", "dtd": "day to day", "o": "out", "q": "questionable", "d": "doubtful"}


def played_all(rec, g):
    """a man has missed nothing only if his games add up to his team's (22-12-2 is 36 games)"""
    n = sum(int(x) for x in re.findall(r"\d+", str(rec or "")))
    return bool(n) and g >= n


def settled(n, firm, spec):
    """how much of the coverage is fact and how much is talk, in words"""
    W = {1: "one", 2: "two", 3: "three", 4: "four", 5: "five", 6: "six", 7: "seven", 8: "eight", 9: "nine"}
    w = lambda k: W.get(k, str(k)); rest = n - firm - spec
    if not firm and not spec: return f"None of these {n} headlines announces anything, and none is openly a rumor either: they're coverage, not news of a decision. "
    a = f"{w(firm).capitalize()} of the {n} headlines report{'s' if firm == 1 else ''} something that has happened: an announcement, a roster move, a confirmed status. " if firm else f"None of the {n} headlines reports anything as done. "
    b = f"{w(spec).capitalize()} {'is' if spec == 1 else 'are'} still talk, worded with a \u201creportedly,\u201d a \u201ccould\u201d or a question mark. " if spec else "None of them is worded as a rumor. " if firm else ""
    return a + b + ((f"The other {w(rest)} {'is' if rest == 1 else 'are'} commentary. ") if rest > 0 and (firm or spec) else "")


def esc_q(h): return h.replace("“", '"').replace("”", '"').strip()


def day_of(iso):
    from .games import ET
    d = datetime.datetime.fromisoformat(iso.replace("Z", "+00:00")).astimezone(ET)
    return f"{d.strftime('%B')} {d.day}"


ROUNDUP = re.compile(r"\b(start(?:\s*'em)?,? sit|start or sit|who should i start|rankings?|takeaways|winners and losers|recap|waiver|pickups?|sleepers?|dfs|picks? (?:&|and) predictions|prop picks|best bets|mock draft|power rankings|week \d+ (?:injur|fantasy|preview|rankings|odds))", re.I)


def clusters(items, now, days=10):
    """player id -> the headlines about him in the window (fantasy roundups, betting picks and lists naming several players don't count)"""
    cut = (now - datetime.timedelta(days=days)).isoformat()
    by = {}
    for it in items:
        if (it.get("d") or "") < cut: continue
        if len(it.get("p") or []) > 2 or it.get("c") in ("fan", "bet") or ROUNDUP.search(it.get("h") or ""): continue
        for pid in (it.get("p") or [])[:2]:
            by.setdefault(pid, []).append(it)
    return by


COACH = re.compile(r"\b(fire[sd]?|firing|dismiss\w*|relieved of|part(?:s|ed)? ways|interim (?:head )?coach|hires?|hired|hiring|names? .{0,40}(?:head )?coach|coaching (?:search|change|candidates?|vacancy)|head coach(?:ing)? (?:job|search|opening|vacancy)|on the hot seat|resign\w*)\b", re.I)


def team_clusters(items, now, days=10):
    """team id -> headlines about a coaching or front-office change at that team (one team per headline)"""
    cut = (now - datetime.timedelta(days=days)).isoformat()
    by = {}
    for it in items:
        if (it.get("d") or "") < cut or len(it.get("t") or []) != 1 or ROUNDUP.search(it.get("h") or ""): continue
        if COACH.search(it.get("h") or ""): by.setdefault(it["t"][0], []).append(it)
    return by


def topic_of(heads):
    """what the story is about now: the last three days of headlines decide when they settle it, the whole window when they don't"""
    new = max(h["d"] for h in heads)[:10]; cut = (datetime.date.fromisoformat(new) - datetime.timedelta(days=2)).isoformat()
    for L in ([h for h in heads if h["d"] >= cut], heads):
        txt = " | ".join(h["h"] for h in L)
        for name, rx in TOPICS:   # a retirement or a suspension is the story the moment one outlet reports it; the rest need two mentions
            if len(rx.findall(txt)) >= (1 if name in ("retirement", "suspension") else 2): return name
    return "news"


# ------------------------------------------------------------------------------------------------ who he is, by league
SEASON = None


def sidelined(who):
    """out, on injured reserve or suspended: his place on the depth chart now says nothing about the job he had"""
    return str(who.get("inj") or "").lower().replace("_", " ") not in ("", "questionable", "probable", "active", "day-to-day")


def nfl_player(pid, S_):
    """name, team, position, a season line, games played and the weeks he played, from bet_inputs.json and the nflverse weekly stats"""
    try: B = json.load(open("bet_inputs.json"))
    except Exception: return None
    p = next((x for x in B.get("players") or [] if x.get("id") == pid), None)
    if not p: return None
    out = {"n": p["n"], "t": p.get("t"), "pos": p.get("p"), "role": p.get("role"), "fpg": p.get("fpg"), "g": p.get("g"), "inj": p.get("inj"), "line": "", "weeks": set()}
    try:
        f = os.path.join(S_.CACHE, f"nflv_stats_player_week_{SEASON}.parquet")
        W = pd.read_parquet(f); W = W[(W.player_id == pid) & (W.season_type == "REG")]
        if len(W):
            s = W.sum(numeric_only=True); out["weeks"] = set(int(w) for w in W.week)
            n = lambda c: int(s.get(c, 0) or 0)
            if p.get("p") == "QB": out["line"] = f"completed {n('completions')} of {n('attempts')} passes for {n('passing_yards'):,} yards, {n('passing_tds')} touchdowns and {n('passing_interceptions')} interceptions"
            elif p.get("p") == "RB": out["line"] = f"{n('carries')} carries for {n('rushing_yards'):,} yards and {n('rushing_tds')} touchdowns, plus {n('receptions')} catches for {n('receiving_yards'):,} yards"
            else: out["line"] = f"{n('receptions')} catches on {n('targets')} targets for {n('receiving_yards'):,} yards and {n('receiving_tds')} touchdowns"
            out["gp"] = len(W)
            A = pd.read_parquet(f); A = A[(A.season_type == "REG") & (A.position == p.get("p"))].groupby("player_id").sum(numeric_only=True)
            cols = {"QB": [("passing_yards", "passing yards"), ("passing_tds", "touchdown passes"), ("passing_epa", "passing EPA, which counts how much every throw helped"), ("rushing_yards", "rushing yards by a quarterback")],
                    "RB": [("rushing_yards", "rushing yards"), ("rushing_tds", "rushing touchdowns"), ("receiving_yards", "receiving yards by a back")]}.get(p.get("p"), [("receiving_yards", "receiving yards"), ("receiving_tds", "receiving touchdowns"), ("targets", "targets")])
            word = {"QB": "quarterbacks", "RB": "running backs", "WR": "wide receivers", "TE": "tight ends"}.get(p.get("p"))
            A = A[A[cols[0][0]] > 0]
            if word and pid in A.index and len(A) >= 20:
                r = sorted(((lab, int((A[c] > A.loc[pid, c]).sum()) + 1) for c, lab in cols if c in A), key=lambda q: q[1])
                out["cmp"] = f"Among {word} this season he ranks " + ", ".join(f"{ordn(k)} in {lab}" for lab, k in r[:-1]) + f" and {ordn(r[-1][1])} in {r[-1][0]}."
    except Exception:
        pass
    out["mates"] = [x for x in B.get("players") or [] if x.get("t") == p.get("t") and x.get("p") == p.get("p") and x.get("id") != pid]
    return out


COMP = {"nba": [("PTS", "scoring", True), ("REB", "rebounding", True), ("AST", "assists", True), ("STL", "steals", True), ("BLK", "blocks", True), ("3PM", "made threes", True)],
        "nhl": [("PTS", "points a game", True), ("G", "goals a game", True), ("A", "assists a game", True), ("SOG", "shots a game", True), ("ATOI", "ice time", True)],
        "goalie": [("GAA", "goals-against average", False)],
        "bat": [("HR", "home runs", True), ("AVG", "batting average", True), ("RBI", "RBIs", True), ("R", "runs", True), ("SB", "steals", True)],
        "pit": [("ERA", "ERA", False), ("WHIP", "WHIP", False), ("K", "strikeouts", True), ("IP", "innings", True), ("W", "wins", True)]}


def ranks(rows, me, cols):
    """where a player stands among the players with a real sample: [(label, rank)], best first. rows: the stat dicts of everyone, his included"""
    out = []
    for k, lab, hi in cols:
        v = me.get(k); vs = [r[k] for r in rows if isinstance(r.get(k), (int, float))]
        if not isinstance(v, (int, float)) or len(vs) < 20: continue
        out.append((lab, 1 + sum(1 for x in vs if (x > v if hi else x < v))))
    return sorted(out, key=lambda r: r[1])


def compare(sport, F, p):
    """a paragraph on how his season ranks in the league, from the season stats in BFS's player files (None when the sample is too small)"""
    s = p.get("season") or {}
    if sport == "mlb": kind, big, floor = ("pit", "IP", 40.0) if "ERA" in s else ("bat", "R", 40)
    elif sport == "nhl": kind, big, floor = ("goalie" if "GAA" in s else "nhl"), None, None
    else: kind, big, floor = sport, None, None
    if kind not in COMP: return None
    g_max = max([q.get("gp") or 0 for q in F.get("players") or []] or [0]); pool = []
    for q in F.get("players") or []:
        z = q.get("season") or {}
        if ("ERA" in z) != (kind == "pit") and sport == "mlb" or ("GAA" in z) != (kind == "goalie") and sport == "nhl": continue
        if (z.get(big) or 0) < floor if big else (q.get("gp") or 0) < .4 * g_max * (.5 if kind == "goalie" else 1): continue
        pool.append(z)
    if len(pool) < 20 or s not in pool: return None
    r = ranks(pool, s, COMP[kind])
    if not r: return None
    who = {"nba": "players", "nhl": "skaters", "goalie": "goalies", "bat": "hitters", "pit": "pitchers"}[kind]; need = {"pit": "40 or more innings", "bat": "40 or more runs scored"}.get(kind, "enough games to compare")
    rank_ = lambda q: f"{ordn(q[1])} in {q[0]}"
    t = f"Among the {len(pool)} {who} with {need}{' last season' if sport == 'mlb' else ' this season'}, he ranks " + (", ".join(rank_(q) for q in r[:3][:-1]) + " and " + rank_(r[:3][-1]) if len(r) > 1 else rank_(r[0])) + "."
    if len(r) >= 4 and r[-1][1] > len(pool) / 2: t += f" His lowest mark of the {len(r)} we checked is {rank_(r[-1])}."
    return t


def thirds(ip):
    """174.33 innings -> '174⅓'"""
    n = round(3 * float(ip or 0)); return f"{n // 3}" + ("", "⅓", "⅔")[n % 3]


def other_player(sport, pid):
    try: F = json.load(open(os.path.join(OUT, f"{sport}_fantasy.json")))
    except Exception: return None
    p = next((x for x in F.get("players") or [] if str(x.get("id")) == str(pid)), None)
    if not p: return None
    s = p.get("season") or {}
    gp = p.get("gp")
    # the fantasy files hold per-game rates for the NBA and NHL and season totals for MLB
    if sport == "nba": line = f"averaged {s.get('PTS', 0):.1f} points, {s.get('REB', 0):.1f} rebounds and {s.get('AST', 0):.1f} assists in {s.get('MIN', 0):.1f} minutes a game"
    elif sport == "nhl" and "GAA" in s:
        sv = s.get("SV", 0) / s["SA"] if s.get("SA") else None
        line = f"a {s['GAA']:.2f} goals-against average" + (f" and a {sv:.3f} save percentage" if sv else "")
    elif sport == "nhl": line = f"averaged {s.get('PTS', 0):.2f} points a game ({s.get('G', 0):.2f} goals and {s.get('A', 0):.2f} assists)"
    elif sport == "mlb" and "ERA" in s: line = f"had a {s['ERA']:.2f} ERA and {int(s.get('K', 0))} strikeouts in {thirds(s.get('IP', 0))} innings last season" + (f", or {9 * s.get('K', 0) / s['IP']:.1f} strikeouts per nine innings" if s.get("IP", 0) >= 20 else "") + (f", with a {s['WHIP']:.2f} WHIP (walks and hits allowed per inning)" if s.get("WHIP") else "")
    elif sport == "mlb" and "AVG" in s: line = f"hit {s['AVG']:.3f}".replace("0.", ".", 1) + f" with {int(s.get('HR', 0))} home runs, {int(s.get('RBI', 0))} RBIs and {int(s.get('R', 0))} runs last season"
    else: line = ""
    return {"cmp": compare(sport, F, p), "n": p["n"], "t": p.get("tid") if sport == "nba" else p.get("tm"), "pos": p.get("pos"), "fpg": p.get("fp") if sport in ("nba", "nhl") else None, "g": gp if sport != "mlb" else None, "inj": p.get("inj"), "line": line, "rk": p.get("rk_p"), "own": p.get("own"),
            "mates": [x for x in F.get("players") or [] if x.get("tm") == p.get("tm") and x.get("pos") == p.get("pos") and str(x.get("id")) != str(pid)]}


def team_key(D, ab):
    if not D or not ab: return None
    if ab in (D.get("teams") or {}): return ab
    return next((k for k, m in (D.get("teams") or {}).items() if m.get("ab") == ab), None)


# ------------------------------------------------------------------------------------------------ the article
def write(sport, pid, heads, D, story, NOW, S_):
    heads = sorted(heads, key=lambda h: h["d"])
    who = nfl_player(pid, S_) if sport == "nfl" else other_player(sport, pid)
    if not who: return None
    name = who["n"]; sur = surname(name)
    topic = topic_of(heads)
    if topic == "news": return None          # game coverage and box-score notes aren't a news story
    # only the headlines that name him and are about this count, as "stories about his health" and in the timeline
    rx_ = dict(TOPICS)[topic]; heads = [h for h in heads if rx_.search(h["h"]) and re.search(rf"\b{re.escape(sur)}\b", h["h"], re.I)]
    if len(heads) < 3 or len({h["s"] for h in heads}) < 2 or heads[-1]["d"] < (NOW - datetime.timedelta(hours=60)).isoformat(): return None
    t = team_key(D, who.get("t")); tm = (D["teams"][t] if t else None)
    team = f"the {tm['n']}" if tm else (who.get("t") or "his team")
    srcs = sorted({h["s"] for h in heads})
    done = trade_done(heads, sur) if topic == "trade" else []
    spec = [h for h in heads if SPEC.search(h["h"]) and h not in done]; firm = [h for h in heads if h in done or FIRM.search(h["h"]) and not SPEC.search(h["h"])]
    sid = f"news-{sport}-{pid}-{topic}"
    bl = []
    what = {"retirement": "his future in the game", "trade": "the trade that sent him to a new team" if done else "trade talk", "discipline": "a league ruling", "suspension": "a suspension", "contract": "his contract", "dispute": "where he stands with his team",
            "injury": "his health", "return": "his return", "news": "a run of reports"}[topic]
    n_, o_ = len(heads), len(srcs); outs = ", ".join(srcs[:-1]) + " and " + srcs[-1] if o_ > 1 else srcs[0]
    last = heads[-1]; nd = (datetime.date.fromisoformat(last["d"][:10]) - datetime.date.fromisoformat(heads[0]["d"][:10])).days + 1
    q = esc_q(last["h"]).rstrip("."); q = q + ("" if q[-1] in "?!" else ".")
    bl.append({"p": f"The newest report on **{name}** is from {last['s']}, on {day_of(last['d'])}: \u201c{q}\u201d "
                    + (f"It's the latest of {n_} stories in {nd} days about {what}, from {outs}." if nd > 1 else f"{outs} ran {n_} stories about {what} that day.")
                    + " Here is what has been reported, what is settled, and what it changes."})
    bl.append({"h": "The latest"})
    bl.append({"news": [item(heads[-1])]})
    # the timeline: the outlets' own headlines, credited and linked
    bl.append({"h": "What's been reported"})
    bl.append({"news": [item(h) for h in heads[-14:]]})
    if len(heads) > 14: bl.append({"p": f"(The {len(heads) - 14} earliest reports are left out above; the full list is in the sources.)"})
    bl.append({"h": "What's confirmed and what isn't"})
    txt = settled(len(heads), len(firm), len(spec))
    if topic == "retirement":
        txt += ("Retirement in pro sports becomes official when the team or league records it, not with a post. " +
                ("BFS hasn't seen a report that the team has made it official." if not any(re.search(r"\b(placed on (?:the )?reserved?/?retired|officially retire|team confirms|confirms retirement)\b", h["h"], re.I) for h in heads) else
                 "A report says it has been made official."))
    elif topic == "trade":
        txt = (f"The trade itself is done. {txt}What's still talk is everything around it: what else his old and new teams do next, and how he fits." if done else
               txt + "A trade is real when the teams announce it; until then it's talk. No headline here reports a completed deal.")
    elif topic == "discipline":
        txt += "A league ruling is official when the league announces it" + (", and at least one headline reports one." if firm else "; none of these headlines reports a final ruling yet.")
    elif topic == "injury":
        txt += ("Timelines in these stories are estimates. " + OFFICIAL.get(sport, "The team's own status update is what counts."))
    bl.append({"p": txt})
    if LEARN.get((sport, topic)) or LEARN.get(("*", topic)):
        t_, ps = LEARN.get((sport, topic)) or LEARN[("*", topic)]
        bl.append({"learn": {"t": t_, "p": ps, "fold": True}})
    # who he is
    bl.append({"h": f"{'How ' + sur + ' did last season' if sport == 'mlb' else poss(sur) + ' season so far'}"})
    line = who.get("line") or ""
    if sport == "nfl": line = (f"has {line} this season" if line else "")
    elif line and not line.startswith(("averaged", "hit", "had")): line = "has " + line + " this season"
    elif line and sport != "mlb": line += " this season" + (", his two teams combined" if done else "")
    bl.append({"p": (f"{name} ({who.get('pos') or ''}{', ' + re.sub('^the ', '', team) if tm else ''}) " + (line or "is on the team's roster") + (f" in {who['gp']} games" if who.get('gp') and line else "") + ". "
                     + (f"He's been averaging {who['fpg']:.1f} fantasy points a game" + (f" as the team's {who['role']}" if who.get("role") and not sidelined(who) else "") + ". " if who.get("fpg") else "")
                     + (f"His current status on the official injury report: {INJ.get(who['inj'].replace('_', ' ').lower(), who['inj'].replace('_', ' ').lower())}." if who.get("inj") else ""))})
    if who.get("cmp"): bl.append({"p": who["cmp"]})
    # the team
    if tm:
        bl.append({"h": f"What it means for {team}"})
        txt = f"{team[0].upper() + team[1:]} are {tm.get('rec')} and {tm.get('rk')}{'th' if 10 <= tm.get('rk', 0) % 100 <= 20 else {1: 'st', 2: 'nd', 3: 'rd'}.get(tm.get('rk', 0) % 10, 'th')} in BFS Power. "
        sp_ = split(sport, pid, t, who, NOW, S_, D)
        if sp_:
            w, x, unit = sp_["w"], sp_["x"], sp_["unit"]
            rec = lambda r: (f"{r['W']} wins in {r['g']} games" if r.get("wins_only") else f"{r['W']}-{r['L']}" + (f"-{r['T']}" if r.get("T") else ""))
            have = lambda r: ("they have " if r.get("wins_only") else "they're ")
            txt += (f"With {sur} in the lineup this season {have(w)}{rec(w)} and {verb(w['m'])} by {abs(w['m']):.1f} {unit}"
                    + (f"; without him {have(x)}{rec(x)} and {verb(x['m'])} by {abs(x['m']):.1f}." if x["g"] else ". He has played in every game this season." if played_all(tm.get("rec"), w["g"]) else "."))
            if x["g"] and x["g"] < 4: txt += f" That's only {x['g']} game{'s' if x['g'] > 1 else ''} without him, too few to read much into; the opponents matter as much as the absence."
            bl.append({"p": txt})
            rc = lambda r: str(r["W"]) if r.get("wins_only") else f"{r['W']}-{r['L']}" + (f"-{r['T']}" if r.get("T") else "")
            rows = [["With " + sur, w["g"], rc(w), f"{w['m']:+.1f}"] + ([f"{w['e']:+.3f}"] if "e" in w else [])]
            if x["g"]: rows.append(["Without", x["g"], rc(x), f"{x['m']:+.1f}"] + ([f"{x['e']:+.3f}"] if "e" in x else []))
            if x["g"]: bl.append({"table": {"cols": ["", "Games", "Wins" if w.get("wins_only") else "Record", sp_["mcol"]] + (["Offense EPA per play"] if "e" in w else []), "rows": [[str(c) for c in r] for r in rows]}})
            if "e" in w and x["g"] >= 3:
                d = w["e"] - x["e"]
                bl.append({"p": f"The offense has averaged {w['e']:+.3f} expected points added (EPA) per play with him and {x['e']:+.3f} without, "
                                + (f"a drop of {abs(d):.3f} a play when he sits, roughly {abs(d) * 62:.1f} points over a typical 62-play game." if d > 0 else
                                   (f"so it has been {'better' if abs(d) >= .05 else 'a little better'} without him, by {abs(d):.3f} a play." + (f" That's {x['g']} games, so some of it may be the opponents." if x["g"] < 6 and abs(d) >= .05 and x["g"] >= 4 else "") if abs(d) >= .02 else "so there has been next to no difference.") if d <= 0 else "")})
            if sp_.get("share"):
                bl.append({"p": sp_["share"]})
            txt = ""
        if txt: bl.append({"p": txt})
        nx = [g for g in sorted(D.get("next") or [], key=lambda g: g["t"]) if t in (g["h"], g["a"])][:1]
        if nx:
            g = nx[0]; home = g["h"] == t; o = g["a"] if home else g["h"]; pw = g.get("p"); pw = (pw if home else 1 - pw) if pw is not None else None
            bl.append({"p": f"Next up: {'vs' if home else 'at'} the {D['teams'].get(o, {}).get('s', o)}" + (f", where BFS gives them a {round(100 * pw)}% chance." if pw is not None else ".")})
    # fantasy
    mates = [m_ for m_ in who.get("mates") or [] if (m_.get("proj") or m_.get("fp"))]
    away = topic in ("injury", "suspension", "retirement", "return", "dispute")      # only an absence hands his work to someone else
    if not away: mates = []
    if (who.get("rk") or mates) and not (topic == "discipline" and (who.get("own") or 0) < 10):
        bl.append({"h": "The fantasy fallout"})
        if sport == "nfl":
            mates = sorted(mates, key=lambda m_: -(m_.get("proj") or 0))[:3]
            bl.append({"p": (f"If {sur} doesn't play, the {who.get('pos')} work on his team falls to " + "; ".join(f"{m_['n']} ({m_.get('role') or 'depth'}, {m_.get('proj', 0):.1f} projected points this week)" for m_ in mates) + ". "
                             if mates else "") + "BFS's projections already use the official injury report and refresh every few hours."})
        else:
            unit_ = "fantasy points last season" if sport == "mlb" else "fantasy points a game"
            bl.append({"p": (f"He ranks {who['rk']}" + ("th" if 10 <= (who['rk'] or 0) % 100 <= 20 else {1: "st", 2: "nd", 3: "rd"}.get((who['rk'] or 0) % 10, "th")) + f" at his position ({who.get('pos')}) in BFS's fantasy rankings and is rostered in {round(who.get('own') or 0)}% of ESPN leagues. " if who.get("rk") else "")
                            + ("If he misses time, the teammates at his position in line for more work are " + "; ".join(f"{m_['n']} ({m_.get('fp', 0):.1f} {unit_})" for m_ in sorted(mates, key=lambda m_: -(m_.get('fp') or 0))[:3]) + "." if mates else "")})
    bl.append({"h": "What we don't know yet"})
    unk = {"dispute": f"Whether {sur} and {team} patch it up, and if they don't, whether the team trades him, releases him or keeps him under contract. ",
           "retirement": f"Whether {sur} has formally told the team or the league, whether this is final, and whether he'll play again this season. ",
           "discipline": "Whether the team asks for a review, and what the ruling changes for the roster and future drafts.",
           "trade": (f"How {sur} fits, and how many minutes and shots he keeps once the new rotation settles. The first few games after a trade say very little: roles usually take weeks to sort out." if done else "Which teams are actually talking, what the price would be, and whether a deal happens at all. Most trade talk never becomes a trade."),
           "contract": {"nfl": "How much is guaranteed. The headline value of an NFL deal is rarely what gets paid; the guarantee and the first-year cap number tell you what the team really committed to.",
                        "nba": "The structure: whether the last year is a player or team option, and what the deal does to the team's luxury-tax and apron position.",
                        "nhl": "The cap hit, which is the contract's average value per season, and whether it comes with trade protection. Both matter more to the team than the total.",
                        "mlb": "The structure: opt-outs, deferred money and how much lands in each year. Those details decide what the contract really costs."}.get(sport, "The final terms, until the deal is signed and announced."),
           "suspension": "Whether there will be an appeal, and the exact games he'll miss.",
           "injury": f"When {sur} is back. Early estimates move in both directions, and the first date reported is rarely the last.",
           "return": "How much he'll play right away, and whether there's a setback.",
           "news": "How this develops."}[topic]
    bl.append({"p": unk})
    bl.append({"p": "This page updates as new reports come in. The headlines belong to the outlets that ran them; the numbers are BFS's."})
    title = {"retirement": f"{name} and the retirement question: everything we know", "trade": f"The {name} trade: everything we know" if done else f"{name} trade talk: everything we know", "discipline": f"The {name} ruling: what we know and what it means",
             "suspension": f"{poss(name)} suspension: what we know and what it means", "contract": f"{poss(name)} contract: what we know", "dispute": f"{name} and {team}: where things stand",
             "injury": f"{poss(name)} injury: what we know and what it means", "return": f"{poss(name)} return: what we know", "news": f"The {name} story: everything we know"}[topic]
    dek = f"{len(heads)} reports from {len(srcs)} outlet{'s' if len(srcs) > 1 else ''}, in order and linked. What's settled, what isn't, and what the numbers say about {name}{'' if name.endswith('.') else '.'}"
    s = story(sid, sport, "news", title, dek, bl, team=t, topic=topic,
              **({"player": {"id": pid, "n": name, "hs": f"https://a.espncdn.com/i/headshots/{sport}/players/full/{pid}.png"}} if sport in ("nba", "nhl", "mlb") else {}))
    s["score"] = len(heads) + 2 * len(srcs)
    s["src"] = [{"s": h["s"], "u": h["u"]} for h in heads]
    return s


def verb(m): return "have outscored teams" if m >= 0 else "have been outscored"


def split(sport, pid, t, who, NOW, S_, D):
    """the team's record and scoring margin in the games he played and the games he missed, this season (with his current team)"""
    try:
        if sport == "nfl":
            from .awards import nfl_week_file
            f, W = S_.nfl_pbp(SEASON), nfl_week_file(SEASON)
            if not f or W is None or W.empty: return None
            P = pd.read_parquet(f)
            P = P[(P.season_type == "REG") & P.play_type.isin(["pass", "run"])]
            from .stories_deep_nfl import NFL_AB
            P["posteam"] = P.posteam.map(lambda x: NFL_AB.get(x, x) if isinstance(x, str) else x)
            W = W[W.season_type == "REG"]
            last = int(W.week.max())                       # weeks after the stats file's last week are unknown, not "missed"
            mine = W[(W.player_id == pid)]; mine_t = mine[mine.team.map(lambda x: NFL_AB.get(x, x)) == t] if "team" in mine else mine
            played = set(int(w) for w in mine_t.week)
            if len(played) < 2: return None
            g = P[P.posteam == t].groupby("week").agg(e=("epa", "mean"))
            rows = []
            for gid, tt, h, a, hs, as_, p, post, neu in D.get("games") or []:   # final scores from the league file
                if t not in (h, a) or hs is None or post: continue
                try: wk = int(str(gid).split("_")[1])
                except Exception: continue
                if wk > last or wk not in g.index: continue
                rows.append((wk in played, (hs - as_) if h == t else (as_ - hs), float(g.e[wk])))
            out = {}
            for k, on in (("w", True), ("x", False)):
                r = [x for x in rows if x[0] == on]
                out[k] = {"g": len(r), "W": sum(1 for x in r if x[1] > 0), "L": sum(1 for x in r if x[1] < 0), "T": sum(1 for x in r if x[1] == 0),
                          "m": sum(x[1] for x in r) / len(r) if r else 0.0, "e": sum(x[2] for x in r) / len(r) if r else 0.0}
            # his share of the team's work in his games
            share = ""
            pos = who.get("pos")
            if pos in ("RB", "WR", "TE"):
                tw = W[(W.week.isin(played)) & (W.team.map(lambda x: NFL_AB.get(x, x)) == t)]
                if pos == "RB" and tw.carries.sum() > 0:
                    share = f"In his games he's had {100 * mine_t.carries.sum() / tw.carries.sum():.0f}% of the team's carries and {100 * mine_t.targets.sum() / max(1, tw.targets.sum()):.0f}% of its targets, the workload someone else has to absorb when he's out."
                elif tw.targets.sum() > 0:
                    share = f"In his games he's drawn {100 * mine_t.targets.sum() / tw.targets.sum():.0f}% of the team's targets and caught passes for {100 * mine_t.receiving_yards.sum() / max(1, tw.receiving_yards.sum()):.0f}% of its receiving yards, the volume someone else has to absorb when he's out."
            out.update(unit="points a game", mcol="Margin per game", share=share)
            return out
        if sport in ("nba", "ncaam", "wnba"):
            from . import deep_bb as B
            from . import sources as S2
            T, P = B.load(sport, D["season"], S2.sdv)
            if T is None: return None
            tid = t; G = B.games_of(T, tid)
            if not len(G): return None
            played = set(P[(P.pid == str(pid)) & (P.team == tid) & P.played].gid)
            if len(played) < 3: return None
            out = {}
            for k, on in (("w", True), ("x", False)):
                r = G[G.gid.isin(played) == on]
                out[k] = {"g": len(r), "W": int((r.m > 0).sum()), "L": int((r.m < 0).sum()), "m": float(100 * r.m.sum() / r.poss.sum()) if len(r) else 0.0}
            out.update(unit="points per 100 possessions", mcol="Margin per 100 possessions")
            return out
        if sport == "nhl":
            from . import stories_deep_nhl as H
            from . import sources as S2
            L = H.load(D["season"], S2.sdv)
            if not L: return None
            T, Sk, Gd = L
            G = T[T.team == t]
            # the NHL box scores use the league's own player ids ('C. McDavid'), so match him by full name through the fantasy list
            try: FN = json.load(open(os.path.join(OUT, "nhl_fantasy.json")))
            except Exception: FN = None
            nm = H.full_names(pd.concat([Sk[["pid", "name", "team"]], Gd[["pid", "name", "team"]]]), FN)
            ids = {k for k, v in nm.items() if v == who["n"]}
            if len(ids) != 1: return None
            played = set(Sk[(Sk.pid.isin(ids)) & (Sk.team == t)].gid) | set(Gd[(Gd.pid.isin(ids)) & (Gd.team == t)].gid)
            if len(played) < 3 or not len(G): return None
            out = {}
            for k, on in (("w", True), ("x", False)):
                r = G[G.gid.isin(played) == on]
                out[k] = {"g": len(r), "W": int((r.m > 0).sum()), "L": int((r.m <= 0).sum()), "m": float(r.m.mean()) if len(r) else 0.0}
            for k in ("w", "x"): out[k]["wins_only"] = True
            out.update(unit="goals a game", mcol="Goal margin per game")
            return out
    except Exception:
        import traceback; traceback.print_exc()
    return None


def item(h):
    """one timeline line: the outlet's headline as published (never rewritten), its outlet, link and time, and whether it states a fact or a report"""
    return {"d": h["d"], "s": h["s"], "u": h["u"], "hl": esc_q(h["h"]), "k": "report" if SPEC.search(h["h"]) else "firm" if FIRM.search(h["h"]) else "news", **({"dd": 1} if h.get("dd") else {})}


def poss(n): return n + ("'" if n.endswith("s") else "'s")


def ordn(k): return f"{k}{'th' if 10 <= k % 100 <= 20 else {1: 'st', 2: 'nd', 3: 'rd'}.get(k % 10, 'th')}"


def write_team(sport, t, heads, D, story, NOW):
    """a coaching or front-office change: the reports in order, what's confirmed, and where the team really stands (BFS's numbers)"""
    if not D or t not in (D.get("teams") or {}): return None
    heads = sorted(heads, key=lambda h: h["d"]); tm = D["teams"][t]; T = D["teams"]; n = len(T)
    srcs = sorted({h["s"] for h in heads}); fired = [h for h in heads if re.search(r"\bfire[sd]?|firing|dismiss|relieved of|part(?:s|ed)? ways", h["h"], re.I)]
    hired = [h for h in heads if re.search(r"\bhire[sd]?|hiring|names? .{0,40}coach", h["h"], re.I)]
    spec = [h for h in heads if SPEC.search(h["h"])]; firm = [h for h in heads if FIRM.search(h["h"]) and not SPEC.search(h["h"])]
    team = f"the {tm['n']}"; Team = "The " + tm["n"]
    what = "a coaching change" if fired or hired else "their coaching situation"
    span = day_of(heads[0]["d"]) + ("" if day_of(heads[0]["d"]) == day_of(heads[-1]["d"]) else f" and {day_of(heads[-1]['d'])}")
    bl = [{"p": f"{Team} have been in the news{' between' if ' and ' in span else ' on'} {span} over {what}: {len(heads)} reports from {len(srcs)} outlets ({', '.join(srcs)}). "
                "Below is every report in order, linked to the original, then what's confirmed and, from BFS's own numbers, how good this team really is and what the rest of the season looks like."}]
    bl.append({"h": "The latest"}); bl.append({"news": [item(heads[-1])]})
    bl.append({"h": "What's been reported"}); bl.append({"news": [item(h) for h in heads[-14:]]})
    bl.append({"h": "What's confirmed and what isn't"})
    bl.append({"p": settled(len(heads), len(firm), len(spec)) + "A coaching change is official when the team announces it; names in a coaching search are candidates until a hire is announced."})
    t_, ps = LEARN[("*", "coach")]; bl.append({"learn": {"t": t_, "p": ps, "fold": True}})
    # where the team stands
    rk = lambda k, rev=False: 1 + sum(1 for o in T.values() if o.get(k) is not None and tm.get(k) is not None and ((o[k] < tm[k]) if rev else (o[k] > tm[k])))
    bl.append({"h": f"How good are {team} really?"})
    unit = {"nfl": "points", "ncaaf": "points", "nba": "points", "ncaam": "points", "nhl": "goals", "mlb": "runs"}.get(sport, "points")
    txt = f"{Team} are {tm.get('rec')}, {ordn(tm.get('rk', 0))} of {n} in BFS Power"
    if tm.get("mov") is not None: txt += f", and they've {'outscored opponents by' if tm['mov'] >= 0 else 'been outscored by'} {abs(tm['mov']):.1f} {unit} a game"
    txt += ". "
    if tm.get("off") is not None and tm.get("def") is not None:
        ro, rd = rk("off"), rk("def")
        txt += f"BFS Power splits into an offense that ranks {ordn(ro)} and a defense that ranks {ordn(rd)}" + (", so the bigger problem is on offense. " if ro > rd + 3 else ", so the bigger problem is on defense. " if rd > ro + 3 else ". ")
    if tm.get("pyth") is not None and tm.get("gp"):
        exp = tm["pyth"] * tm["gp"]; dw = tm["w"] + tm.get("t", 0) / 2 - exp
        txt += (f"Their point differential says a team like this would usually have about {exp:.0f} wins; they have {tm['w']}"
                + (", so the record is about right." if abs(dw) < 1.5 else f", so they've been {'lucky' if dw > 0 else 'unlucky'} by roughly {abs(dw):.0f} win{'s' if abs(dw) >= 1.5 else ''}, mostly in close games." ))
    bl.append({"p": txt})
    H = tm.get("hist") or []
    if len(H) >= 6:
        bl.append({"chart": {"type": "line", "title": f"{tm['s']}: BFS Power through the {D.get('slabel', '')} season", "y": f"{unit} vs an average team",
                             "series": [{"name": tm["s"], "color": "#" + (tm.get("c") or "888888"), "pts": to_now([[h[0], h[1]] for h in H], D, tm["P"])}]}})
    if tm.get("l10"): bl.append({"p": f"Their last ten: {tm['l10']}" + (f", and the current streak is {tm['strk']}." if tm.get("strk") else ".")})
    nx = [g for g in sorted(D.get("next") or [], key=lambda g: g["t"]) if t in (g["h"], g["a"])][:3]
    if nx:
        parts = []
        for g in nx:
            home = g["h"] == t; o = g["a"] if home else g["h"]; pw = g.get("p"); pw = (pw if home else 1 - pw) if pw is not None else None
            parts.append(f"{'vs' if home else 'at'} the {T.get(o, {}).get('s', o)}" + (f" ({round(100 * pw)}%)" if pw is not None else ""))
        bl.append({"h": "What's next"}); bl.append({"p": "Next up, with BFS's win chances: " + "; ".join(parts) + ". Whoever is coaching, these numbers come from the players on the field; BFS will update the ratings as games are played."})
    bl.append({"h": "What we don't know yet"})
    bl.append({"p": "Who will coach the team for the long run, whether more changes follow, and how the players respond. BFS reports what outlets have published and adds its own numbers; it doesn't speculate beyond the reports."})
    title = (f"{Team} make a coaching change: what we know and what the numbers say" if fired and firm else
             f"{poss(Team)} coaching situation: everything we know")
    s = story(f"news-{sport}-team-{t}-coach", sport, "news", title,
              f"{len(heads)} reports from {len(srcs)} outlets, in order and linked, and how good the team really is by BFS's numbers.", bl, team=t, topic="coach")
    s["score"] = len(heads) + 2 * len(srcs); s["src"] = [{"s": h["s"], "u": h["u"]} for h in heads]
    return s


def news_stories(load, story, NOW, S_, old):
    """at most six new news explainers per league a day; one already written keeps its id and is updated as new reports arrive"""
    try: A = json.load(open(os.path.join(OUT, "news_archive.json")))
    except Exception: return []
    global SEASON
    SEASON = NOW.year if NOW.month >= 6 else NOW.year - 1
    out = []
    def age(s): return (NOW - datetime.datetime.fromisoformat(s.get("first", s["at"]))).total_seconds() / 86400
    for sport in ("nfl", "nba", "nhl", "mlb", "ncaam", "ncaaf"):
        items = A.get(sport) or []
        if not items: continue
        D = load(sport)
        C = clusters(items, NOW)
        cands = []
        for pid, heads in C.items():
            srcs = {h["s"] for h in heads}; recent = [h for h in heads if h["d"] >= (NOW - datetime.timedelta(hours=60)).isoformat()]
            if len(heads) < 3 or len(srcs) < 2 or not recent: continue
            big = 10 if topic_of(heads) in ("retirement", "trade", "suspension", "dispute") else 0     # the rarer, bigger stories go first
            cands.append((big + len(recent) * 2 + len(heads) + len(srcs), pid, heads))
        for t, heads in team_clusters(items, NOW).items():
            srcs = {h["s"] for h in heads}; recent = [h for h in heads if h["d"] >= (NOW - datetime.timedelta(hours=60)).isoformat()]
            if len(heads) < 3 or len(srcs) < 2 or not recent: continue
            cands.append((12 + len(recent) * 2 + len(heads) + len(srcs), "team:" + t, heads))
        cands.sort(key=lambda c: -c[0])
        made_today = sum(1 for s in old if s.get("sport") == sport and s.get("kind") == "news" and age(s) < 1)
        existing = {s["id"] for s in old if s.get("kind") == "news"}
        for sc, pid, heads in cands[:12]:
            try: s = write_team(sport, pid[5:], heads, D, story, NOW) if pid.startswith("team:") else write(sport, pid, heads, D, story, NOW, S_)
            except Exception:
                import traceback; traceback.print_exc(); s = None
            if not s: continue
            if s["id"] in existing: out.append(s); continue        # keep an existing explainer current
            if made_today >= 6: continue          # (busy days, like a trade deadline, have more)
            out.append(s); made_today += 1
    return out
