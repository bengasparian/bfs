"""Daily season stories: one a day for every league in season, about the season rather than last night's game.

Four kinds take turns (each league is on a different one each day, so the feed always has a mix):
  ladder  - where every team stands: the tiers by BFS Power, who has a record better or worse than their play
  race    - a stat-leader race from the league leaders (a different category each time)
  movers  - who has climbed and who has slipped in BFS Power over the last two weeks
  awards  - the award ladders (MVP and the rest) as they stand today
Every number comes straight from the data files the site already shows (data/<league>.json, data/leaders.json).
"""
import datetime, hashlib, re
from .stories_more import pick, f1, nm

LEAGUE = {"nba": "NBA", "wnba": "WNBA", "nhl": "NHL", "mlb": "MLB", "ncaam": "college basketball", "ncaaf": "college football", "nfl": "NFL",
          "epl": "Premier League", "laliga": "La Liga", "bund": "Bundesliga", "seriea": "Serie A", "ligue1": "Ligue 1", "mls": "MLS", "ucl": "Champions League"}
DULL = re.compile(r"kick|punt|return|fumble|penalt|turnover|foul|minutes|games played|offside|card", re.I)   # not a race anyone follows
UNIT = {"nba": "points", "wnba": "points", "nhl": "goals", "mlb": "runs", "ncaam": "points", "ncaaf": "points", "nfl": "points"}
COURT = {"nba": "court", "wnba": "court", "ncaam": "court", "nhl": "rink", "mlb": "field", "nfl": "field", "ncaaf": "field"}
KINDS = ["ladder", "race", "movers", "awards"]

def kind_today(sport, day):
    """each league on a different kind each day"""
    off = int(hashlib.md5(sport.encode()).hexdigest()[:4], 16)
    return KINDS[(day.toordinal() + off) % len(KINDS)]

def unit1(sport, x):
    u = UNIT[sport]; d = 1 if u == "points" else 2; return f"{x:.{d}f} {u if abs(round(x, d)) != 1 else u[:-1]}"

THE = {"ncaam": "college basketball", "ncaaf": "college football", "laliga": "La Liga", "seriea": "Serie A", "ligue1": "Ligue 1", "mls": "MLS"}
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
def race(sport, LD, story, NOW):
    cats = [c for c in (LD or {}).get("cats") or [] if len(c.get("rows") or []) >= 5 and not DULL.search(c.get("n") or "")]
    if not cats: return None
    c = cats[NOW.date().toordinal() % min(len(cats), 8)]; R = c["rows"][:8]; key = f"{sport}-race-{c['k']}-{NOW.date()}"
    for r in R:
        if r.get("dv") and str(r["dv"]).isdigit() and len(str(r["dv"])) >= 4: r["dv"] = f"{int(r['dv']):,}"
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
        if float(b["v"]) < 12 and float(a["v"]) == int(float(a["v"])):   # small counts: say how many, not a percentage
            g_ = int(round(gap)); lede += " " + (f"A lead of {g_} is nothing this early; one good week changes it." if g_ <= 2 else f"That's a {g_}-{c['n'].lower().split()[0].rstrip('s')} cushion."); raise ValueError
        lede += " " + (f"That's a gap of {abs(rel) * 100:.0f}%, a big one." if rel > .12 else
                       f"That's close enough that one big week could flip it." if rel < .04 else f"That's a gap of {abs(rel) * 100:.0f}%: a real lead, but one that can go.")
    except Exception: pass
    blocks = [{"p": lede},
              {"p": f"Behind them: " + "; ".join(f"**{r['n']}** ({r['tm']}) {r['dv']}" for r in R[2:6]) + "."},
              {"chart": {"type": "bars", "title": f"{c['n']}, {LD.get('season', '')}", "y": c.get("ab") or c["n"], "of": "player",
                         "bars": [{"x": r["n"].split()[-1], "v": round(float(r["v"]), 3), "hi": i == 0, "tip": f"{r['n']} ({r['tm']}) {r['dv']}"} for i, r in enumerate(R)],
                         "note": "The league's own leaderboard (only players who qualify)."}}]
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
def awards(sport, LD, story, NOW):
    A = [a for a in (LD or {}).get("awards") or [] if len(a.get("rows") or []) >= 4 and all(r.get("line") and r.get("n") and r.get("tm") for r in a["rows"][:5])]
    if not A: return None
    a = A[NOW.date().toordinal() % len(A)]; R = a["rows"][:5]; key = f"{sport}-awards-{a['k']}-{NOW.date()}"
    name = re.sub(r"\s*\([^)]*\)", "", a["n"]).replace(" ladder", "").replace(" race", "")
    if "Trophy" in name: name = "the " + name
    ch = R[0].get("p") is not None; dv = R[0].get("dv"); why = R[0].get("why") or []; gap = ch and R[0]["p"] - (R[1].get("p") or 0)
    case = f" What sets this case apart: {', '.join(why[:2])}." if why else ""
    if a.get("final"): return None
    if ch:
        mood = "It would take a collapse to lose it from here." if gap > .5 else "There is daylight behind, but not enough to relax." if gap > .2 else "Nobody has run away with it."
        lede = pick(key, f"**{R[0]['n']}** ({R[0]['tm']}) has a {dv} chance to win {name}, by BFS's numbers. {mood} The season so far: {R[0].get('line', '')}.",
                    f"Right now {name} belongs to **{R[0]['n']}** ({R[0]['tm']}), at {dv}. {mood} The line: {R[0].get('line', '')}.",
                    f"BFS makes **{R[0]['n']}** ({R[0]['tm']}) the {name} favorite at {dv}. {mood} The numbers: {R[0].get('line', '')}.") + case
        rest = " ".join(f"**{r['n']}** ({r['tm']}) is at {r['dv']}: {r.get('line', '')}." for r in R[1:4])
        mv = [r for r in a["rows"][:6] if len(r.get("h") or []) > 2]; mv = sorted(mv, key=lambda r: -abs(r["h"][-1][1] - r["h"][-3][1]))[:1]
        extra = [{"p": f"The biggest mover lately is **{r['n']}**, from {r['h'][-3][1] * 100:.0f}% to {r['h'][-1][1] * 100:.0f}%."} for r in mv if abs(r["h"][-1][1] - r["h"][-3][1]) >= .05]
        blocks = [{"p": lede}, {"p": rest}, *extra, {"p": f"Where the odds come from: BFS learned from every past vote it has data for which numbers separate a winner from the field. {a.get('acc') or ''}"}]
    else:
        lede = f"**{R[0]['n']}** ({R[0]['tm']}) leads the {name} race with {R[0].get('dv')}. {R[0].get('line', '')}."
        blocks = [{"p": lede}, {"p": "Chasing: " + "; ".join(f"**{r['n']}** ({r['tm']}), {r.get('dv')}" for r in R[1:5]) + "."}]
    title = (pick(key + "t", f"{name} race: {R[0]['n']} leads at {dv}", f"Who wins {name}? {R[0]['n']} is the favorite at {dv}", f"{R[0]['n']} is out in front for {name}" if gap > .2 else f"The {name} race is wide open") if ch
             else f"{name} race: {R[0]['n']} sets the pace")
    return story(key, sport, "season", title, f"The top five in the {name} race and the case for each.", blocks, players=[r["id"] for r in R if r.get("id")])

def season_stories(load, story, NOW, ET):
    """one season story a day for each league in season"""
    NOW = NOW.astimezone(ET)                     # every key and "today" is the US Eastern date, so a late-evening run never makes a second piece
    out = []; day = NOW.date()
    try: LDS = (load("leaders") or {}).get("sports") or {}
    except Exception: LDS = {}
    for sport in ("nba", "nhl", "nfl", "ncaam", "ncaaf", "mlb", "wnba"):
        D = load(sport)
        if not D or D.get("state") != "in": continue
        k = kind_today(sport, day); order = KINDS[KINDS.index(k):] + KINDS[:KINDS.index(k)]
        for kk in order:                         # today's kind, or the next one that has something to say
            try:
                s = ladder(sport, D, story, NOW) if kk == "ladder" else movers(sport, D, story, NOW) if kk == "movers" else race(sport, LDS.get(sport), story, NOW) if kk == "race" else awards(sport, LDS.get(sport), story, NOW)
            except Exception as e:
                import traceback; traceback.print_exc(); s = None
            if s: out.append(s); break
    # soccer: one league's scoring or assist race each day, taking turns
    lgs = [lg for lg in ("epl", "laliga", "bund", "seriea", "ligue1", "mls") if (LDS.get(lg) or {}).get("cats") and (((load(lg) or {}).get("state") == "in" and (load(lg) or {}).get("next")))]   # games still to play
    if lgs:
        lg = lgs[day.toordinal() % len(lgs)]
        try:
            s = race(lg, LDS.get(lg), story, NOW)
            if s: out.append(s)
        except Exception:
            import traceback; traceback.print_exc()
    return out
