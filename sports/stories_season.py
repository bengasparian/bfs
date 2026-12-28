"""Daily season stories: one a day for every league in season, about the season rather than last night's game.

Five kinds take turns (each league is on a different one each day, so the feed always has a mix):
  ladder  - where every team stands: the tiers by BFS Power, who has a record better or worse than their play
  race    - a stat-leader race from the league leaders (a different category each time)
  movers  - who has climbed and who has slipped in BFS Power over the last two weeks
  awards  - the award races (MVP and the rest) as they stand today
  best    - the player power rankings: the ten best players, a position, the best young players, who is playing above or below his level,
            or which team has the most top players (a different one each time)
Every number comes straight from the data files the site already shows (data/<league>.json, data/leaders.json, data/pr_<league>.json).
"""
import datetime, hashlib, re
from .stories_deep import surname
from .stories_more import pick, f1, nm
from .stories_soccer import season_over

LEAGUE = {"nba": "NBA", "wnba": "WNBA", "nhl": "NHL", "mlb": "MLB", "ncaam": "college basketball", "ncaaf": "college football", "nfl": "NFL",
          "epl": "Premier League", "laliga": "La Liga", "bund": "Bundesliga", "seriea": "Serie A", "ligue1": "Ligue 1", "mls": "MLS", "ucl": "Champions League"}
DULL = re.compile(r"kick|punt|return|kickoff|fumble|interception yards|penalt|turnover|foul|minutes|games played|offside|card", re.I)   # not a race anyone follows
UNIT = {"nba": "points", "wnba": "points", "nhl": "goals", "mlb": "runs", "ncaam": "points", "ncaaf": "points", "nfl": "points"}
COURT = {"nba": "court", "wnba": "court", "ncaam": "court", "nhl": "rink", "mlb": "field", "nfl": "field", "ncaaf": "field"}
KINDS = ["ladder", "race", "movers", "awards", "best"]

DONE = {}                                         # {story id without its date: the last day it ran}, from the stories already on the site
def ran(base, day, gap=6):
    """was this very topic covered in the last `gap` days? (today's own story doesn't count: every run of the day writes the same one)"""
    d = DONE.get(base); return bool(d) and 0 < (day - d).days <= gap

def kind_today(sport, day):
    """each league on a different kind each day"""
    off = int(hashlib.md5(sport.encode()).hexdigest()[:4], 16)
    return KINDS[(day.toordinal() + off) % len(KINDS)]

def unit1(sport, x):
    u = UNIT[sport]; d = 1 if u == "points" else 2; return f"{x:.{d}f} {u if abs(round(x, d)) != 1 else u[:-1]}"

THE = {"ncaam": "college basketball", "ncaaf": "college football", "laliga": "La Liga", "seriea": "Serie A", "ligue1": "Ligue 1", "mls": "MLS", "mlb": "MLB"}
def the_lg(sport): return THE.get(sport) or f"the {LEAGUE.get(sport, sport.upper())}"

def who(sport, m, cap=True):
    """("The **Boston Celtics**", "are", "have", "rank") or, for college football names without a mascot, ("**Ohio State**", "is", "has", "ranks")"""
    if sport == "ncaaf": return (f"**{m['n']}**", "is", "has", "ranks", "it", "its")
    return (f"{'The' if cap else 'the'} **{m['n']}**", "are", "have", "rank", "they", "their")

def L(sport, D): return LEAGUE[sport] if sport in ("ncaam", "ncaaf") else (D.get("label") or LEAGUE[sport])

# ------------------------------------------------------------------ ladder
def ladder(sport, D, story, NOW):
    T = D["teams"]; ts = sorted([t for t in D["order"] if T[t].get("gp", 0) >= 3], key=lambda t: T[t]["rk"])
    if len(ts) < 8: return None
    college = sport in ("ncaam", "ncaaf"); top = ts[:25] if college else ts
    a, b = T[top[0]], T[top[1]]; gap = a["P"] - b["P"]; u = UNIT[sport]; key = f"{sport}-ladder-{NOW.date()}"; A_ = who(sport, a)
    lede = pick(key + "l",
                f"Start at the top: {A_[0][0].lower()+A_[0][1:] if A_[0].startswith('The') else A_[0]} ({a['rec']}) {A_[1]} the best team in {the_lg(sport)} right now by BFS Power, about {unit1(sport, a['P'])} better than an average team on a neutral {COURT[sport]}.",
                f"Nobody in {the_lg(sport)} is playing better than {A_[0][0].lower()+A_[0][1:] if A_[0].startswith('The') else A_[0]} ({a['rec']}). BFS Power has {'them' if A_[4] == 'they' else 'it'} {unit1(sport, a['P'])} better than an average team on a neutral {COURT[sport]}.",
                f"If you had to bet on one {L(sport, D)} team tonight against an average opponent on a neutral {COURT[sport]}, BFS would take {A_[0][0].lower()+A_[0][1:] if A_[0].startswith('The') else A_[0]} ({a['rec']}) and make {'them' if A_[4] == 'they' else 'it'} about a {a['P']:.1f}-{UNIT[sport][:-1]} favorite.")
    B_ = who(sport, b)
    lede += " " + (f"{B_[0]} ({b['rec']}) {B_[1]} level with {'them' if A_[4] == 'they' else 'it'}." if gap < .05 else f"{B_[0]} ({b['rec']}) {B_[1]} right behind, only {unit1(sport, gap)} back." if gap < 1.5 else
                   f"That's {unit1(sport, gap)} clear of {B_[0][0].lower()+B_[0][1:] if B_[0].startswith('The') else B_[0]} ({b['rec']}) in second, which is a real gap this far into the season.")
    n = len(top); cut1, cut2, cut3 = max(3, n // 6), max(6, n // 2), max(8, n - n // 5)
    sos_rank = {t: i + 1 for i, t in enumerate(sorted(top, key=lambda t: -(T[t].get("sos") or 0)))}   # 1 = toughest schedule
    tier = [("Contenders", top[:cut1]), ("In the hunt", top[cut1:cut2])] + ([("Next group", top[cut2:])] if college else [("Middle of the pack", top[cut2:cut3]), ("Long way to go", top[cut3:])])
    TR = [[lab if j == 0 else "", T[t]["rk"], nm(D, t, False), T[t]["rec"], f1(T[t]["mov"]), f1(T[t]["P"])] for lab, L_ in tier for j, t in enumerate(L_)]
    ago = (NOW.date() - datetime.timedelta(days=27)).isoformat(); rise = {t: T[t]["P"] - old[-1] for t in top for old in [[v for d_, v in T[t].get("hist") or [] if d_ <= ago]] if old}
    g1 = T[top[cut1 - 1]]["P"] - T[top[cut1]]["P"]; hot = max(rise, key=rise.get) if rise else None; big = 1 if u == "points" else .15
    blocks = [{"p": lede}, {"h": "The tiers"},
              {"p": f"The line under the contenders is {'a real one' if g1 >= big else 'thin'}: No. {cut1} and No. {cut1 + 1} are {g1:.{1 if u == 'points' else 2}f} {u} apart."
                    + (f" {who(sport, T[hot])[0]} {who(sport, T[hot])[2]} gained the most ground in the last four weeks, {unit1(sport, rise[hot])}." if hot and rise[hot] >= big else "")},
              {"table": {"cols": ["Tier", "Rank", "Team", "Record", "Margin", "Power"], "rows": TR, "teams": top}}]
    # the team whose record and play disagree the most
    wp = {t: (T[t]["w"] + T[t].get("t", 0) / 2) / T[t]["gp"] for t in top}
    rec_rank = {t: i + 1 for i, t in enumerate(sorted(top, key=lambda t: -wp[t]))}
    diff = max(top, key=lambda t: abs(rec_rank[t] - T[t]["rk"]))
    d = rec_rank[diff] - T[diff]["rk"]
    if abs(d) >= 4:
        m = T[diff]
        n_ = len(top); hard = sos_rank[diff] <= n_ // 4; soft = sos_rank[diff] > n_ - n_ // 4
        typ = sorted(abs(T[t]["mov"]) for t in top)[n_ // 2]          # a typical margin, either way
        para = None; W = who(sport, m)
        if d > 0 and m["mov"] > 0:
            para = f"{W[0]} {W[1]} {m['rec']}, only the No. {rec_rank[diff]} record here, but {W[4]} {W[3]} **No. {m['rk']}** in BFS Power: {W[4]} {W[2]} outscored teams by {abs(m['mov']):.1f} a game, and records tend to catch up with margins. Keep an eye on {'them' if W[4] == 'they' else 'it'}."
        elif d > 0 and hard:
            para = f"{W[0]} {W[1]} {m['rec']}, only the No. {rec_rank[diff]} record here, but {W[4]} {W[3]} **No. {m['rk']}** in BFS Power: {W[4]} {W[2]} played one of the toughest schedules here (No. {sos_rank[diff]} of {n_} by difficulty), which {W[5]} {f1(m['mov'])} margin a game doesn't show."
        elif d < 0 and soft:
            para = f"{W[0]} {W[1]} {m['rec']}, the No. {rec_rank[diff]} record here, but BFS Power has {'them' if W[4] == 'they' else 'it'} only **No. {m['rk']}**: {W[4]} {W[2]} done it against one of the softest schedules here (No. {sos_rank[diff]} of {n_} by difficulty)."
        elif d < 0 and m["mov"] <= typ / 2:
            para = f"{W[0]} {W[1]} {m['rec']}, the No. {rec_rank[diff]} record here, but BFS Power has {'them' if W[4] == 'they' else 'it'} only **No. {m['rk']}**: {W[5]} scoring margin is just {f1(m['mov'])} a game, so close results have done a lot of the work, and those tend to even out."
        if para:
            blocks.append({"h": "Better (or worse) than the record says"})
            blocks.append({"p": para})
    blocks.append({"chart": {"type": "bars", "title": f"BFS Power, {D['slabel']}" + (" (top 25)" if college else ""), "y": f"{u} better than average", "of": "team",
                             "bars": [{"x": T[t].get("ab") or nm(D, t), "v": round(T[t]["P"], 2), "hi": i < cut1, "tip": f"{T[t]['n']} {T[t]['rec']}"} for i, t in enumerate(top)],
                             "note": "BFS Power: how many points (or goals, or runs) a team would beat an average team by on a neutral site, from this season's margins."}})
    LG_ = L(sport, D); LC = LG_[:1].upper() + LG_[1:]
    title = pick(key + "t", f"{'The top 25 in ' + LG_ if college else 'Every ' + LG_ + ' team'}, sorted into tiers", f"{LC} tiers: {nm(D, top[0])}, {nm(D, top[1])} and who's chasing them",
                 f"{LC} tiers: who's for real, and whose record is lying")
    return story(f"{sport}-ladder-{NOW.date()}", sport, "season", title, f"Where the lines fall between the contenders and everyone else, and the record that doesn't match the play.", blocks, teams=top[:6])

# ------------------------------------------------------------------ race
WORDS = {3: "three", 4: "four", 5: "five", 6: "six"}
cap = lambda t: t[:1].upper() + t[1:]

def chase(sport, c, R, D, PR, key=""):
    """the part of a race piece under the leaderboard: the leader's pace, what the chasers need, and how good BFS says these players are"""
    T = (D or {}).get("teams") or {}; a, b = R[0], R[1]; out = []; left = {}
    for g in (D or {}).get("rest") or []: left[g[1]] = left.get(g[1], 0) + 1; left[g[2]] = left.get(g[2], 0) + 1
    A, Bt = T.get(str(a.get("tid"))) or {}, T.get(str(b.get("tid"))) or {}; la, lb = left.get(str(a.get("tid")), 0), left.get(str(b.get("tid")), 0); va, vb = float(a["v"]), float(b["v"])
    count = va == int(va) and va >= 5 and not re.search(r"per game|average|percent|rating|plus", c["n"], re.I); her = sport == "wnba"; he, his, him = ("she", "her", "her") if her else ("he", "his", "him"); what = c["n"].lower()
    if count and A.get("gp") and Bt.get("gp") and la >= 2 and lb >= 2:
        fa = va / A["gp"] * (A["gp"] + la); need = (fa - vb) / lb; rate = vb / Bt["gp"]; d = 0 if max(va, fa) >= 400 else 1; f = lambda x, k: f"{x:,.{k}f}"
        out.append({"h": pick(key + "p", "The pace", "What it takes to catch up", "Where this is heading")}); up = need / max(rate, 1e-9)
        the_ = "" if (UNIT.get(sport) or "goals") == "goals" and sport != "nhl" else "the "
        out.append({"p": f"{cap(the_ + str(A.get('s') or a['tm']))} have {la} games left. If **{a['n']}** keeps producing at the same rate per team game, {he} finishes with about **{f(fa, 0)}** {what}. To catch {him}, **{b['n']}** would need about {f(need, d)} a game over the {lb} games {the_}{Bt.get('s') or b['tm']} have left; {he} has averaged {f(rate, d)} so far. "
                    + ("That takes a real jump." if up > 1.5 else "That's a step up, not a miracle." if up > 1.15 else "That's close to what " + he + " already does, so this one is open.")})
    by = {str(p.get("e")): p for p in (PR or {}).get("players") or [] if p.get("e")}; one = {x["k"]: (x.get("n") or x["k"]) for x in (PR or {}).get("groups") or []}
    q = [(r_, by[str(r_["id"])]) for r_ in R[:6] if str(r_.get("id")) in by and by[str(r_["id"])].get("rp")]
    if len(q) >= 3:
        top = min(q, key=lambda x: x[1].get("rk") or 9999); lo = max(q, key=lambda x: x[1].get("rk") or 9999)
        out.append({"h": pick(key + "h", "Leading a stat isn't the same as being the best", "How good are these players overall?", "Beyond this one number")})
        t = pick(key + "b", "BFS also ranks every player on everything " + he + " does, not one column.", f"One column only says so much, so here is where BFS's player rankings, which count everything a player does, put them.", f"BFS's player rankings look at the whole game, not just {what}.") + " " + (f"Of the top {WORDS[len(q)]}" if len(q) == len(R[:6]) else "Of the names above that BFS ranks") + f", **{top[0]['n']}** ranks highest: No. {top[1]['rk']} in {the_lg(sport)}." if top[1].get("rk") else ""
        if t and top[0] is not a and q[0][0] is a: t += f" **{a['n']}** is " + (f"No. {q[0][1]['rk']}" if q[0][1].get("rk") else "outside the overall list") + "."
        elif t and lo[1].get("rk") and lo[1]["rk"] > 60: t += f" **{lo[0]['n']}** is the other end of it: high on this list, No. {lo[1]['rk']} overall."
        if t: out.append({"p": t})
        else: out.pop()
    return out

def _lead_says(stat, gap, top):
    """a lead counted in whole things (goals, shutouts, sacks): could one game close it, and is it a big share of what the leader has?"""
    n = {1: "One", 2: "Two", 3: "Three", 4: "Four", 5: "Five"}.get(gap, str(gap))
    if "shutout" in stat: return f"{n} shutout{'s' if gap > 1 else ''} is a real lead, because nobody gets more than one a night."
    if gap <= 1: return "One is nothing: a single good night ties it."
    if gap >= .25 * top: return f"A lead of {gap} on a total of {top} is a big one."
    if gap <= 3: return f"{n} is a lead one big night can wipe out."
    return f"{n} is a lead that takes a hot week or two to close."


def race(sport, LD, story, NOW, D=None, PR=None):
    cats = [c for c in (LD or {}).get("cats") or [] if len(c.get("rows") or []) >= 5 and not DULL.search(c.get("n") or "")]
    if not cats: return None
    cats = [c for c in cats[:8] if not ran(f"{sport}-race-{c['k']}", NOW.date())]
    if not cats: return None
    c = cats[NOW.date().toordinal() % len(cats)]; c = {**c, "n": re.sub(r"free throws percentage", "Free Throw Percentage", re.sub(r"3 points field goal percentage", "3-Point Percentage", c["n"], flags=re.I), flags=re.I)}; c["n"] = re.sub(r"\b(Per|Game|A|Of|In|And|On|Goals|Percentage|Average|Shot|Saves|Yards|Touchdowns|Runs|Batted|Wins|Losses|Allowed|Against)\b", lambda m: m[0].lower() if m.start() else m[0], c["n"]); R = c["rows"][:8]; key = f"{sport}-race-{c['k']}-{NOW.date()}"
    for r in R:
        if r.get("dv") and str(r["dv"]).isdigit() and len(str(r["dv"])) >= 4: r["dv"] = f"{int(r['dv']):,}"
    for r in R:      # what the page shows must tell two players apart: .484 as 48.4, a rating of 125.86 as 125.9
        v = float(r["v"])
        if re.search("percentage", c["n"], re.I) and sport in ("nba", "wnba", "ncaam") and v <= 1: r["dv"] = f"{100 * v:.1f}"
        elif v != int(v) and re.fullmatch(r"\d+", str(r.get("dv") or "")): r["dv"] = f"{v:.1f}"
    a, b, cc = R[0], R[1], R[2]; tie = a.get("dv") == b.get("dv")
    if tie:
        lede = f"It's a dead heat in {c['n'].lower()}: **{a['n']}** ({a['tm']}) and **{b['n']}** ({b['tm']}) are tied at {a['dv']}."
    else:
        lede = pick(key, f"**{a['n']}** ({a['tm']}) leads {the_lg(sport)} in {c['n'].lower()} at **{a['dv']}**, with **{b['n']}** ({b['tm']}) next at {b['dv']}.",
                    f"The {c['n'].lower()} race belongs to **{a['n']}** for now. The {a['tm']} {'star' if sport != 'ncaaf' else 'standout'} is at **{a['dv']}**, ahead of **{b['n']}** ({b['tm']}) at {b['dv']}.",
                    f"Look at the {c['n'].lower()} leaderboard and **{a['n']}** ({a['tm']}) is on top: **{a['dv']}**. **{b['n']}** ({b['tm']}) is the closest chaser at {b['dv']}.")
    try:
        if tie: raise ValueError
        gap = float(a["v"]) - float(b["v"]); rel = gap / max(1e-9, abs(float(b["v"])))
        if float(b["v"]) < 20 and float(a["v"]) == int(float(a["v"])) and float(b["v"]) == int(float(b["v"])):   # small counts: say how many, not a percentage
            g_ = int(round(gap)); lede += " " + _lead_says(c["n"].lower(), g_, int(float(a["v"]))); raise ValueError
        lede += " " + (f"That's a gap of {abs(rel) * 100:.0f}%, a big one." if rel > .20 else
                       f"That's close enough that one good day could flip it." if rel < .04 else f"That's a gap of {abs(rel) * 100:.0f}%: a real lead, but one that can go.")
    except Exception: pass
    blocks = [{"p": lede},
              {"p": ((lambda E: f"Level with {b['n']}: " + "; ".join(f"**{r['n']}** ({r['tm']})" for r in E) + ". ")([r for r in R[2:6] if r["dv"] == b["dv"]]) if cc["dv"] == b["dv"] else "")
                    + (lambda E: "Behind them: " + "; ".join(f"**{r['n']}** ({r['tm']}) {r['dv']}" for r in E) + "." if E else "")([r for r in R[2:6] if r["dv"] != b["dv"]])},
              {"chart": {"type": "bars", "title": f"{c['n']}, {LD.get('season', '')}", "y": c.get("ab") or c["n"], "of": "player",
                         "bars": [{"x": surname(r["n"]), "v": round(float(r["v"]), 3), "hi": i == 0, "tip": f"{r['n']} ({r['tm']}) {r['dv']}"} for i, r in enumerate(R)],
                         "note": "The league's own leaderboard (only players who qualify)."}}]
    try: blocks += chase(sport, c, R, D, PR, key)
    except Exception as e: print("  race extras:", sport, e)
    title = f"{c['n']} race: {a['n']} and {b['n']} in a dead heat" if tie else pick(key + "t", f"{c['n']} race: {a['n']} out front", f"Who leads {the_lg(sport)} in {c['n'].lower()}? {a['n']}, for now",
                 f"Chasing {a['n']}: the {c['n'].lower()} leaderboard")
    return story(key, sport, "season", title, f"The top of the {c['n'].lower()} leaderboard and how close the chase is.", blocks, players=[r["id"] for r in R[:5] if r.get("id")])

# ------------------------------------------------------------------ movers
def movers(sport, D, story, NOW):
    T = D["teams"]; ago = (NOW.date() - datetime.timedelta(days=13)).isoformat(); ch = {}
    for t in D["order"]:
        h = T[t].get("hist") or []
        old = [v for d, v in h if d <= ago]
        if old and T[t].get("gp", 0) >= 5: ch[t] = T[t]["P"] - old[-1]
    if len(ch) < 8: return None
    up = sorted(ch, key=lambda t: -ch[t])[:3]; dn = sorted(ch, key=lambda t: ch[t])[:3]
    if ch[up[0]] < (0.5 if UNIT[sport] == "points" else 0.1): return None
    key = f"{sport}-movers-{NOW.date()}"; u = UNIT[sport]; typ = sorted(abs(x) for x in ch.values())[len(ch) // 2]
    def rise(t): m = T[t]; return f"**{m['n']}** ({m['rec']}, {m['l10']} in their last 10) are up {unit1(sport, ch[t])} to No. {m['rk']}"
    def fall(t): m = T[t]; return f"**{m['n']}** ({m['rec']}, {m['l10']} in their last 10) are down {unit1(sport, -ch[t])} to No. {m['rk']}"
    lede = pick(key, f"Two weeks is a long time in {the_lg(sport)}. Nobody has made more of it than the **{T[up[0]]['n']}**, whose BFS Power rating is up {unit1(sport, ch[up[0]])} since {datetime.date.fromisoformat(ago).strftime('%B %-d')}.",
                f"The biggest climber in {the_lg(sport)} over the last two weeks? The **{T[up[0]]['n']}**, up {unit1(sport, ch[up[0]])} in BFS Power since {datetime.date.fromisoformat(ago).strftime('%B %-d')}.",
                f"Some teams are heating up and some are cooling off. In {the_lg(sport)}, the **{T[up[0]]['n']}** have climbed the most in BFS Power over the last two weeks: {unit1(sport, ch[up[0]])}.")
    blocks = [{"p": lede}, {"h": "Rising"}, {"p": "; ".join(rise(t) for t in up) + "."}, {"h": "Slipping"}, {"p": "; ".join(fall(t) for t in dn) + "."},
              {"p": f"For scale: the typical {L(sport, D)} team has moved {typ:.{1 if u == 'points' else 2}f} {u} in these two weeks, so {'these are big moves' if ch[up[0]] >= 2.5 * typ else 'the top of this list is a real move, and the rest is closer to ordinary'}. BFS Power moves when results beat or miss what it expected, so a climb means a team has been better than its old rating, not just that it won."},
              {"chart": {"type": "bars", "title": f"Change in BFS Power since {datetime.date.fromisoformat(ago).strftime('%b %-d')}", "y": f"{u} gained or lost", "of": "team",
                         "bars": [{"x": T[t].get("ab") or nm(D, t), "v": round(ch[t], 2), "hi": t in up, "tip": f"{T[t]['n']}: now No. {T[t]['rk']}"} for t in up + dn[::-1]],
                         "note": "The three biggest risers and fallers."}}]
    title = pick(key + "t", f"{L(sport, D)[:1].upper() + L(sport, D)[1:]} risers and fallers: {T[up[0]]['s'] if T[up[0]].get('s') else T[up[0]]['n']} on the move", f"Who's hot and who's not in {the_lg(sport)}: {nm(D, up[0])} up, {nm(D, dn[0])} down",
                 f"Two weeks of movement in {the_lg(sport)}, from {nm(D, up[0])} to {nm(D, dn[0])}")
    return story(key, sport, "season", title, "The teams that have climbed and slipped the most in BFS Power over the last two weeks.", blocks, teams=up + dn)

# ------------------------------------------------------------------ awards
def track(fr, p):
    """how often a leader this sure, this far into a season, went on to win: every award together, seasons the model hadn't seen (awards_model.json, cal_test)"""
    from .awards_live import MODEL
    C = MODEL.get("cal_test") or {}
    if not C or fr is None or p is None: return ""
    k = min(C, key=lambda x: abs(float(x) - fr)); q = min(C[k], key=lambda b: abs(b[0] - p))
    if abs(q[0] - p) > .12: return ""
    when = {"0.25": "a quarter of the way in", "0.5": "halfway through", "0.75": "three quarters of the way in", "1.0": "at the end of the season"}.get(k)
    return f" One award is a small sample, so here is the same check on all of them together: leaders BFS gave about {q[0] * 100:.0f}% {when} won {q[1] * 100:.0f}% of the time ({q[2]} races)." if when else ""


def awards(sport, LD, story, NOW):
    A = [a for a in (LD or {}).get("awards") or [] if len(a.get("rows") or []) >= 4 and all(r.get("line") and r.get("n") and r.get("tm") for r in a["rows"][:5])]
    A = [a for a in A if not a.get("final") and a["k"] != "best" and not ran(f"{sport}-awards-{a['k']}", NOW.date(), 4)]
    if not A: return None
    a = A[NOW.date().toordinal() % len(A)]; R = a["rows"][:5]; key = f"{sport}-awards-{a['k']}-{NOW.date()}"
    name = re.sub(r"\s*\([^)]*\)", "", a["n"]).replace(" ladder", "").replace(" race", "")
    if "Trophy" in name: name = "the " + name
    ch = R[0].get("p") is not None; dv = R[0].get("dv"); why = R[0].get("why") or []; gap = ch and R[0]["p"] - (R[1].get("p") or 0)
    case = f" What sets this case apart: {', '.join(why[:2])}." if why else ""
    if a.get("final"): return None
    if ch:
        early = (a.get("fr") or 1) < .6
        mood = ("That's a big lead for this early, and there's plenty of season left to lose it in." if early else "It would take a collapse to lose it from here.") if gap > .5 else "There is daylight behind, but not enough to relax." if gap > .2 else "Nobody has run away with it."
        lede = pick(key, f"**{R[0]['n']}** ({R[0]['tm']}) has a {dv} chance to win {name}, by BFS's numbers. {mood} The season so far: {R[0].get('line', '')}.",
                    f"Right now {name} belongs to **{R[0]['n']}** ({R[0]['tm']}), at {dv}. {mood} The line: {R[0].get('line', '')}.",
                    f"BFS makes **{R[0]['n']}** ({R[0]['tm']}) the {name} favorite at {dv}. {mood} The numbers: {R[0].get('line', '')}.") + case
        rest = " ".join(f"**{r['n']}** ({r['tm']}) is at {r['dv']}: {r.get('line', '')}." for r in R[1:4])
        mv = [r for r in a["rows"][:6] if len(r.get("h") or []) > 2]; mv = sorted(mv, key=lambda r: -abs(r["h"][-1][1] - r["h"][-3][1]))[:1]
        extra = [{"p": f"The biggest mover lately is **{r['n']}**, from {r['h'][-3][1] * 100:.0f}% to {r['h'][-1][1] * 100:.0f}%."} for r in mv if abs(r["h"][-1][1] - r["h"][-3][1]) >= .05]
        blocks = [{"p": lede}, {"p": rest}, *extra, {"p": f"Where the odds come from: BFS learned from every past vote it has data for which numbers separate a winner from the field. {a.get('acc') or ''}" + track(a.get("fr"), R[0]["p"])}]
    else:
        lede = f"**{R[0]['n']}** ({R[0]['tm']}) leads the {name} race with {R[0].get('dv')}. {R[0].get('line', '')}."
        blocks = [{"p": lede}, {"p": "Chasing: " + "; ".join(f"**{r['n']}** ({r['tm']}), {r.get('dv')}" for r in R[1:5]) + "."}]
    title = (pick(key + "t", f"{name} race: {R[0]['n']} leads at {dv}", f"Who wins {name}? {R[0]['n']} is the favorite at {dv}", f"{R[0]['n']} is out in front for {name}" if gap > .2 else f"The {name} race is wide open") if ch
             else f"{name} race: {R[0]['n']} sets the pace")
    title = title[:1].upper() + title[1:]
    return story(key, sport, "season", title, f"The top five in the {name} race and the case for each.", blocks, players=[r["id"] for r in R if r.get("id")])

# ------------------------------------------------------------------ the best players
ONE = {"Guards": "guard", "Forwards": "forward", "Centers": "center", "Goalkeepers": "goalkeeper", "Goalies": "goalie", "Defenders": "defender", "Midfielders": "midfielder", "Quarterbacks": "quarterback", "Running backs": "running back",
       "Wide receivers": "wide receiver", "Tight ends": "tight end", "Edge rushers": "edge rusher", "Interior linemen": "defensive tackle", "Linebackers": "linebacker", "Cornerbacks": "cornerback", "Safeties": "safety", "Kickers": "kicker", "Defensemen": "defenseman",
       "Defensive line": "defensive lineman", "Defensive backs": "defensive back", "Starting pitchers": "starting pitcher", "Relief pitchers": "reliever", "Catchers": "catcher", "First base": "first baseman", "Second base": "second baseman", "Third base": "third baseman",
       "Shortstop": "shortstop", "Left field": "left fielder", "Center field": "center fielder", "Right field": "right fielder", "Designated hitter": "designated hitter"}
many = lambda o: o[:-3] + "men" if o.endswith("man") else o[:-1] + "ies" if o.endswith("ty") else o + "s"
WORD = {"pts": "points", "reb": "rebounds", "ast": "assists", "blk": "blocks", "stl": "steals", "ts": "% true shooting", "g": "goals", "a": "assists", "sv": "saves", "gsax": "goals saved above expected", "yds": "yards", "tds": "touchdowns", "td": "touchdowns", "int": "interceptions thrown",
        "rec": "catches", "tk": "tackles", "tkl": "tackles", "sk": "sacks", "ints": "interceptions", "di": "interceptions", "avg": " average", "hr": "homers", "ops": " OPS", "xer": " expected ERA", "kp": "% strikeouts", "cs": "clean sheets"}
SHOW = {"nba": ["pts", "reb", "ast", "ts"], "wnba": ["pts", "reb", "ast"], "ncaam": ["pts", "reb", "ast"], "nhl": ["g", "a", "gsax"], "nfl": ["yds", "tds", "int", "rec", "tk", "sk", "ints"], "ncaaf": ["yds", "td", "int", "rec", "tkl", "sk", "di"], "mlb": ["avg", "hr", "ops", "xer", "kp"]}

def best(sport, R, D, story, NOW):
    P = [p for p in (R or {}).get("players") or [] if p.get("rk")]
    if len(P) < 60: return None
    T = (D or {}).get("teams") or {}; G = {g["k"]: g["n"] for g in R["groups"]}; C = {c["k"]: (i, c) for i, c in enumerate(R["cols"])}; P.sort(key=lambda p: p["rk"]); day = NOW.date(); wk = day.toordinal() // len(KINDS)
    lg = the_lg(sport); one = lambda p: ONE.get(G[p["g"]], G[p["g"]].lower().rstrip("s")); per = " a game" if sport in ("nba", "wnba", "ncaam") else ""; out_ = lambda p: (" He is on injured reserve right now." if p["out"] == "Injured reserve" else " He is on the injured list right now." if p["out"] == "Injured list" else f" He is {p['out'].lower()} right now.") if p.get("out") else ""
    def line(p):
        o = []
        for k in SHOW.get(sport, ["g", "a", "cs", "sv"]):
            if k not in C: continue
            i, c = C[k]; v = p["st"][i] if i < len(p["st"]) else None
            if v is None or k == "kp" and p["g"] not in ("SP", "RP") or c.get("g") and (("PIT" if p["g"] in ("SP", "RP") else "BAT") if sport == "mlb" else p["g"]) not in (list(c["g"]) if sport == "nhl" else c["g"].split(",")) or not v and k not in ("int",): continue
            x = f"{v:,.{c.get('d', 0)}f}"; x = x[:-2] if k in ("sk", "gsax") and x.endswith(".0") else x; w = WORD[k]; x = x.lstrip("0") if k in ("avg", "ops") else x
            o.append(f"{x}{w}" if w[0] in " %" else f"{x} {w[:-1] if x == '1' and w.endswith('s') else 'interception thrown' if x == '1' and k == 'int' else 'catch' if x == '1' and k == 'rec' else w}")
        o = o[:4]
        if per and "pts" in C and len(o) > 2: return f"{', '.join(o[:2])} and {o[2]}{per}" + (f" on {o[3]}" if len(o) > 3 else "")
        return ", ".join(o)
    def tag(p): return f"**{p['n']}** ({p['t']})"
    te = [v for v in ((R.get("test") or {}).get("pos") or {}).values() if v.get("last") is not None and v.get("r") is not None and v.get("n")]; wn = sum(v["n"] for v in te) or 1
    better = R.get("test", {}).get("kind") == "next" and sum(v["r"] * v["n"] for v in te) / wn > sum(v["last"] * v["n"] for v in te) / wn + .005      # did it beat last season's number at calling the next one?
    why = {"p": "What the ranking means: how good a player is, not what he is paid or what he is worth in fantasy. This season counts most, earlier ones count less, and a player with little playing time is held closer to an ordinary one until he proves it. " + ("Every position is on one scale. " if R.get("one_scale") else "Players are measured against the regulars at their own position. ") + f"The full list is on the {L_(sport)} page, under Player rankings."}
    def board(L, pos=False):
        ids = [str(p.get("ti") or "") for p in L]
        return {"table": {"cols": ["Rank", "Player", "Team"] + (["In the league"] if pos else ["Position", "At position"]) + ["This season alone"], "rows": [[str(p["rp"] if pos else p["rk"]), p["n"], p["t"]] + ([str(p["rk"])] if pos else [one(p), str(p["rp"])]) + [str(p["rks"]) if p.get("rks") else "–"] for p in L], **({"teams": ids, "tcol": 2} if all(i in T for i in ids) else {}), "hm": [] if pos else [4]}}
    base = lambda p: p["n"] if sport in SOC else re.sub(r"\s+(Jr\.?|Sr\.?|II|III|IV)$", "", p["n"]).split(" ")[-1]
    last = lambda p, L: base(p) if sum(base(q) == base(p) for q in L) == 1 else p["n"][0] + ". " + base(p)
    NUMS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"]; wd = lambda i, cap=True: (NUMS[i] if cap else NUMS[i].lower()) if i <= 10 else str(i)
    AND = lambda L: L[0] if len(L) == 1 else ", ".join(L[:-1]) + " and " + L[-1]
    def top():
        A = P[:10]; a, b = A[0], A[1]; g = a["o"] - b["o"]; s = {}
        for p in A: s[p["g"]] = s.get(p["g"], 0) + 1
        m = max(s, key=s.get); ln = line(a)
        lede = pick(f"{sport}{day}b", f"If you could borrow one player for one game in {lg}, BFS's rankings say to take {tag(a)}.", f"The best player in {lg} right now, by BFS's numbers, is {tag(a)}.", f"{tag(a)} sits on top of BFS's {LEAGUE[sport]} player rankings.") + \
            f" {tag(b)} is second, " + ("a clear step behind." if g >= 1.5 else "and it's close.") + (f" The season so far: {ln}." if ln else "") + out_(a)
        cold = [p for p in A if p.get("rks") and p["rks"] > max(30, len(P) // 12)]; hot = [p for p in A if p.get("rks") and p["rks"] <= p["rk"] and p is not a][:2]
        body = [{"p": "The rest of the ten: " + "; ".join(f"{p['rk']}. {tag(p)}, {one(p)}" for p in A[1:]) + "."}]
        if hot: body.append({"p": f"{' and '.join(tag(p) for p in hot)} {'has' if len(hot) == 1 else 'have'} backed it up this year: on this season's play alone {'he ranks' if len(hot) == 1 else 'they rank'} {' and '.join('No. ' + str(p['rks']) for p in hot)}."})
        if cold: body.append({"p": f"{tag(cold[0])} is here on his whole record. On this season alone he would be No. {cold[0]['rks']}, and if that keeps up he won't stay in the ten."})
        body.append({"p": f"{wd(s[m])} of the ten are {many(ONE.get(G[m], G[m].lower()))}."} if s[m] >= 4 else {"p": f"No position owns the list: the ten come from {wd(len(s), False)} different ones."} if len(s) >= 4 else {"p": ""})
        return "top", pick(f"{sport}{day}bt", f"The ten best players in {lg} right now", f"{a['n']} and the nine behind him: {lg}'s best players today", f"Who is the best player in {lg}? BFS says {a['n']}"), "BFS's player rankings, and what this season has done to them.", [{"p": lede}, *[b_ for b_ in body if b_["p"]], board(A), why], A
    def pos():
        L = [g["k"] for g in R["groups"] if g.get("ov") and sum(p["g"] == g["k"] for p in P) >= 12 and g["k"] not in ("K", "DH")]
        if len(L) < 2: return None
        k = L[(wk // 5) % len(L)]; A = [p for p in P if p["g"] == k][:8]; a, b, c = A[:3]; o1 = one(a); n = many(o1)
        S_ = sorted((p for p in P if p["g"] == k and p.get("rps")), key=lambda p: p["rps"])[:1]
        lede = pick(f"{sport}{k}{day}", f"The best {o1} in {lg}? BFS's rankings have {tag(a)} first, then {tag(b)} and {tag(c)}.", f"Ask BFS for the best {o1} in {lg} and the answer is {tag(a)}, No. {a['rk']} among all players. {tag(b)} is second (No. {b['rk']}) and {tag(c)} third (No. {c['rk']}).") + out_(a)
        ps = [f"{tag(p)}: {line(p)}" for p in A[:5] if line(p)]
        body = [{"p": lede}] + ([{"p": "What they've done this season. " + ". ".join(ps) + "."}] if len(ps) >= 3 else []) + [{"p": f"Next in line: " + "; ".join(f"{tag(p)}" for p in A[3:]) + "."}]
        if S_ and S_[0] is not a: x = S_[0]; body.append({"p": f"Go by this season alone and the answer changes: {tag(x)} has played the best of anyone at the position, though his full record puts him No. {x['rp']}."})
        elif S_: body.append({"p": f"It isn't just reputation. {a['n']} is also No. 1 at the position on this season's play alone."})
        return "pos-" + k, pick(f"{sport}{k}t{day}", f"Ranking {lg}'s best {n}: {a['n']} is No. 1", f"Who is the best {o1} in {lg}? {a['n']} leads the list", f"The best {n} in {lg}, in order"), f"The top eight {n} in BFS's player rankings, and who is pushing them.", body + [board(A, True), why], A
    def young():
        lim = {"nba": 23, "nhl": 23, "nfl": 24, "mlb": 25, "wnba": 25}.get(sport); A = [p for p in P if lim and p.get("age") and p["age"] <= lim][:8]
        if len(A) < 8: return None
        a = A[0]; up = [p for p in A if p["rk"] <= 25]
        lede = f"Nobody {lim} or younger in {lg} is better than {tag(a)}. He is {a['age']}, and he is already No. {a['rk']} among all players." + (f" This season: {line(a)}." if line(a) else "") + out_(a)
        return "young", pick(f"{sport}{day}y", f"The best {lim}-and-under players in {lg}", f"{a['n']} leads {lg}'s next wave", f"{lg[:1].upper() + lg[1:]}'s best young players, ranked".replace("The the", "The")), f"The eight best players aged {lim} or younger, in BFS's rankings.", \
            [{"p": lede}, {"p": "After him: " + "; ".join(f"{tag(p)}, {p['age']}, {one(p)} (No. {p['rk']} overall)" for p in A[1:]) + "."}, {"p": f"{wd(len(up))} of the eight are already among the 25 best players in {lg}, whatever their age." if len(up) > 1 else f"Most are still on the way up: {'only ' + up[0]['n'] + ' is' if up else 'none of them is'} among the 25 best players in {lg} yet."}, board(A), why], A
    def form():
        A = [p for p in P if p.get("s") is not None and p.get("rks") and p["rk"] <= 150]
        hi = [p for p in sorted(A, key=lambda p: -(p["s"] - p["o"])) if p["s"] - p["o"] >= 1][:4]; lo = sorted((p for p in A if p["rk"] <= 60), key=lambda p: p["s"] - p["o"])[:4]
        if len(hi) < 3 or len(lo) < 4 or hi[0]["s"] - hi[0]["o"] < 2 or lo[0]["o"] - lo[0]["s"] < 3: return None
        a, z = hi[0], lo[0]
        return "form", pick(f"{sport}{day}f", f"Above their level, below their level: {lg} stars this season", f"{z['n']} is better than this, and {a['n']} may be this good", f"Who is having a career year in {lg}, and who isn't"), "This season's play against each player's full record.", \
            [{"p": f"BFS keeps two rankings of every player: how good he is on his whole record, and how he has played this season. Most of the time they agree. For {tag(a)} they don't: he is No. {a['rks']} on this season alone and No. {a['rk']} on his full record." + (f" The line: {line(a)}." if line(a) else "")},
             {"h": "Playing above their record"}, {"p": "; ".join(f"{tag(p)}, No. {p['rks']} this season against No. {p['rk']} on his record" for p in hi) + "."},
             {"h": "Playing below it"}, {"p": "; ".join(f"{tag(p)}, No. {p['rks']} against No. {p['rk']}" for p in lo) + f". {z['n']} is still No. {z['rk']} overall because one season counts for only part of the ranking." + out_(z)},
             {"p": "Which side wins? Usually something in between, which is why the main ranking blends the two." + (" In BFS's tests on past seasons the blend was a better guide to a player's next season than his latest one was." if better else "")}, board(hi + lo), why], hi + lo
    def depth():
        N = 100 if len(P) >= 300 else 50; c = {}
        for p in P[:N]:
            L_ = c.setdefault(p["t"], [])
            if p["n"] not in [q["n"] for q in L_]: L_.append(p)          # a two-way player is on the list twice, as a hitter and as a pitcher
        A = sorted(c, key=lambda t: (-len(c[t]), -sum(p["o"] for p in c[t])))[:6]
        if len(A) < 6 or len(c[A[0]]) < 3: return None
        tie_ = [t for t in A if len(c[t]) == len(c[A[0]])]; a = A[0]; tid = c[a][0].get("ti"); rk = (T.get(tid) or {}).get("rk"); rec = (T.get(tid) or {}).get("rec"); none = len([t for t in T if t not in {p.get("ti") for L_ in c.values() for p in L_}]) if T and all(p.get("ti") for L_ in c.values() for p in L_) else 0
        full = (T.get(tid) or {}).get("n") or a; the = "" if sport in SOC or sport == "ncaaf" else "the "; nt = lambda t: f"{the}**{(T.get(c[t][0].get('ti')) or {}).get('n') or t}**"
        lede = (f"No team has more of the {N} best players in {lg} than {nt(a)}, with {wd(len(c[a]), False)}: " if len(tie_) == 1 else f"{wd(len(tie_)) if len(tie_) < 11 else len(tie_)} teams share the lead with {wd(len(c[a]), False)} of the {N} best players in {lg} each: {AND([nt(t) for t in tie_])}. Go by how high they rank and the edge goes to {nt(a)}: ") + \
            ", ".join(p["n"] + f" (No. {p['rk']})" for p in c[a]) + "."
        see = f" It shows: {rec} and No. {rk} in BFS Power." if rk and rec and rk <= 5 else f" It hasn't shown yet: {rec}, and No. {rk} in BFS Power." if rk and rec and rk >= 12 else f" The team is No. {rk} in BFS Power." if rk else ""
        return "depth", pick(f"{sport}{day}d", f"Which team has the most top players in {lg}?", f"Counting stars: where {lg}'s {N} best players are", f"{full}: the deepest roster in {lg}?"), f"Where the {N} best players in {lg} are, in BFS's rankings.", \
            [{"p": lede + see}, {"p": "Next: " + "; ".join(f"**{(T.get(c[t][0].get('ti')) or {}).get('n') or t}** with {len(c[t])} ({', '.join(p['n'] for p in c[t][:3])}{' and more' if len(c[t]) > 3 else ''})" for t in A[1:]) + "."}] + ([{"p": f"{wd(none)} teams have nobody on the list." if none > 1 else "One team has nobody on the list."}] if none and none < 40 else []) + \
            [{"chart": {"type": "bars", "title": f"Players among the {N} best in {lg}", "y": "players", "of": "team", "bars": [{"x": t, "v": len(c[t]), "hi": t == a, "tip": f"{t}: {len(c[t])}"} for t in A]}}, why], c[a]
    V = [top, pos, form, young, depth]; s0 = wk % len(V)
    for f in V[s0:] + V[:s0]:
        r = f()
        if r and not ran(f"{sport}-best-{r[0]}", day):
            k, title, dek, blocks, who_ = r
            if sport == "wnba":          # the sentences above are written for men's leagues
                HER = {"He": "She", "he": "she", "his": "her", "His": "Her", "him": "her"}; sh = lambda x: re.sub(r"\b(He|he|His|his|him)\b", lambda m: HER[m[0]], x); blocks = [{**b, "p": sh(b["p"])} if "p" in b else b for b in blocks]; title, dek = sh(title), sh(dek)
            return story(f"{sport}-best-{k}-{day}", sport, "season", title[:1].upper() + title[1:], dek, blocks, players=[p.get("e") or p["i"] for p in who_[:5]])
    return None

def L_(sport): return LEAGUE[sport]

SOC = {"epl", "laliga", "bund", "seriea", "ligue1", "mls"}

def season_stories(load, story, NOW, ET):
    """one season story a day for each league in season"""
    NOW = NOW.astimezone(ET)                     # every key and "today" is the US Eastern date, so a late-evening run never makes a second piece
    out = []; day = NOW.date(); DONE.clear()
    for s in (load("stories") or {}).get("stories") or []:
        m = re.fullmatch(r"(.+)-(\d{4}-\d\d-\d\d)", s.get("id", "")) if s.get("kind") == "season" else None
        if m: d = datetime.date.fromisoformat(m[2]); DONE[m[1]] = max(d, DONE.get(m[1], d)) if d < day else DONE.get(m[1], datetime.date(2000, 1, 1))
    try: LDS = (load("leaders") or {}).get("sports") or {}
    except Exception: LDS = {}
    def pr(sp):
        try: return load("pr_" + sp)
        except Exception: return None
    for sport in ("nba", "nhl", "nfl", "ncaam", "ncaaf", "mlb", "wnba"):
        D = load(sport)
        if not D or D.get("state") != "in" or season_over(D, 5): continue
        k = kind_today(sport, day); order = KINDS[KINDS.index(k):] + KINDS[:KINDS.index(k)]
        for kk in order:                         # today's kind, or the next one that has something to say
            if kk in ("ladder", "movers") and ran(f"{sport}-{kk}", day, 4): continue
            try:
                s = ladder(sport, D, story, NOW) if kk == "ladder" else movers(sport, D, story, NOW) if kk == "movers" else race(sport, LDS.get(sport), story, NOW, D, pr(sport)) if kk == "race" else best(sport, pr(sport), D, story, NOW) if kk == "best" else awards(sport, LDS.get(sport), story, NOW)
            except Exception as e:
                import traceback; traceback.print_exc(); s = None
            if s: out.append(s); break
    # soccer: one league each day, taking turns: its scoring or assist race, or (where BFS rates players) its best players
    lgs = [lg for lg in ("epl", "laliga", "bund", "seriea", "ligue1", "mls") if (LDS.get(lg) or {}).get("cats") and (((load(lg) or {}).get("state") == "in" and (load(lg) or {}).get("next")))]   # games still to play
    for lg in lgs[day.toordinal() % max(1, len(lgs)):] + lgs[:day.toordinal() % max(1, len(lgs))]:
        try:
            s = (best(lg, pr(lg), load(lg), story, NOW) if (day.toordinal() // len(lgs)) % 2 else None) or race(lg, LDS.get(lg), story, NOW, load(lg), pr(lg))
            if s: out.append(s); break
        except Exception:
            import traceback; traceback.print_exc()
    return out
