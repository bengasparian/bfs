"""BFS deep dives: long-form analysis pieces written the way a good analyst would break a team or a number down.

Three kinds, in every basketball league in season (numbers from sports/deep_bb.py):
  without   what happened to a team since a regular went missing (or since he came back): record and margin with and without
            him (adjusted for who they played), where the drop shows up in the four factors, who took his minutes and shots and
            his starting spot, his on/off before he left, the game-by-game log, the good news and the bad, and what comes next.
  diagnosis why a team is as bad (or as good) as it is: how the season got here, offense or defense, the four factors on both
            ends turned into points, the players (efficiency, usage, on/off, against their own past seasons), the coaching
            evidence (leads that got away, close games, rotation churn, discipline), health, luck and schedule, then a verdict
            that splits the blame (or, for a good team, says what is real and what could derail it).
  hidden    a number nobody is talking about: the most extreme team or player split in the league that BFS has not written
            about lately (leads blown, comebacks, points off turnovers, the paint, bench scoring, opponents' three-point luck,
            close games, free throws, on/off): how it compares across the league, what is behind it and who drives it, whether
            it matters for winning, whether it lasts, and the good and the bad of it.

Every number is computed from the data, and a claim the data cannot support is not made: an absence is called an injury only
when the box score or the injury report says so, and coaching is judged only on what box scores can show (the piece says so).
"""
import math, datetime
import numpy as np, pandas as pd
from . import deep_bb as B
from .stories_more import pick
from .lasts import r as LR, f2, seasons as LN, L as LASTS, shuffle_p, chance

LEAGUE = {"nba": "the NBA", "wnba": "the WNBA", "ncaam": "Division I"}
SEASON_G = {"nba": 82, "wnba": 44, "ncaam": 31}
WINS_PER_PT = {"nba": 2.7, "wnba": 1.4, "ncaam": 1.0}   # wins over a season per point of net rating (per 100 possessions)
PER = B.PERIOD


# ------------------------------------------------------------------------------------------------ formatting
def rnd(x, n=1):
    k = 10 ** n
    return math.copysign(math.floor(abs(x) * k + 0.5 + 1e-9) / k, x)


def n1(x, n=1): return f"{rnd(float(x), n):.{n}f}"
def sg(x, n=1):
    r = rnd(float(x), n)
    return f"+{r:.{n}f}" if r > 0 else (f"-{abs(r):.{n}f}" if r < 0 else f"{0:.{n}f}")
def pc(x, n=1): return f"{rnd(100 * float(x), n):.{n}f}%"
def ordn(k):
    k = int(k)
    return f"{k}{'th' if 10 <= k % 100 <= 20 else {1: 'st', 2: 'nd', 3: 'rd'}.get(k % 10, 'th')}"
def rec(w, l): return f"{int(w)}-{int(l)}"
def plural(k, w, ws=None): return f"{int(k)} {w if int(k) == 1 else (ws or w + 's')}"
def cap(s): return s[:1].upper() + s[1:]
def fl(x): return round(float(x), 1)


def rk_txt(r, n, sport, high_good=True):
    """'3rd-best in the NBA' / 'the worst in the NBA' / '211th of 365'"""
    lg = f"in {LEAGUE[sport]}"
    if r == 1: return f"the best {lg}" if high_good else f"the worst {lg}"
    if r == n: return f"the worst {lg}" if high_good else f"the best {lg}"
    if (sport == "ncaam" and n > 60) or .4 * n < r <= .6 * n: return f"{ordn(r)} of {n}"          # "15th-worst" of 30 is just the middle
    if r <= n / 2: return f"{ordn(r)}-{'best' if high_good else 'worst'} {lg}"
    return f"{ordn(n + 1 - r)}-{'worst' if high_good else 'best'} {lg}"


class Tm:
    """how a team is named: first mention 'the Milwaukee Bucks', after that 'the Bucks'; the city or school is 'Milwaukee'
    (college: 'the Boston College Eagles', 'the Eagles', 'Boston College')"""
    def __init__(self, D, t, sport):
        m = D["teams"][t]; self.t = t; self.m = m
        full, short = m.get("n") or m.get("s"), m.get("s") or m.get("n")
        if sport == "ncaam":
            masc = full[len(short):].strip() if full.startswith(short + " ") else (full.split()[-1] if len(full.split()) > 1 else "")
            self.full = f"the {full}" if masc else short
            self.short = f"the {masc}" if masc else short
            self.place = short[:-3] + " State" if short.endswith(" St") else short
        else:
            self.full, self.short = f"the {full}", f"the {short}"
            self.place = full[: -len(short)].strip() if full.endswith(short) and len(full) > len(short) else full
        self.Full, self.Short = cap(self.full), cap(self.short)


def tname(D, o):
    return D["teams"][o]["s"] if o in D["teams"] else "a non-Division I team"


def oname(D, o, sport):
    """an opponent in a sentence: 'the Bucks', 'Duke' (college: the school), 'a non-Division I team'"""
    if o not in D["teams"]: return "a non-Division I team"
    return D["teams"][o]["s"] if sport == "ncaam" else "the " + D["teams"][o]["s"]


def poss_(name): return name + ("'" if name.endswith("s") else "'s")


PARTICLE = {"st", "van", "von", "de", "la", "le", "del", "della", "di", "da", "dos", "der", "den", "ter", "el", "al", "vander", "mac"}


def surname(n):
    """the name a writer uses on second mention: 'Amon-Ra St. Brown' -> 'St. Brown', 'James van Riemsdyk' -> 'van Riemsdyk', 'Gary Payton II' -> 'Payton'"""
    p = [x for x in n.split() if x.rstrip(".").lower() not in ("jr", "sr", "ii", "iii", "iv", "v")]
    if not p: return n
    i = len(p) - 1
    while i > 1 and p[i - 1].rstrip(".").lower() in PARTICLE: i -= 1
    return " ".join(p[i:])


def opp_power(D, o):
    m = D["teams"].get(o)
    if m: return m["P"]
    return float(np.percentile([x["P"] for x in D["teams"].values()], 3))   # a non-Division I opponent: rated like the weakest teams


def adj_margin(D, rows):
    """average margin adjusted for opponent strength (BFS Power: points better than an average team) and home court"""
    h = (D.get("model") or {}).get("hfa") or 0
    v = [r.m + opp_power(D, r.opp) - (h if r.home else -h) * 0.5 for r in rows.itertuples()]
    return float(np.mean(v)) if v else float("nan")


def at_day(D):
    """the US Eastern date the ratings were made on (the file's own stamp is in UTC, a day ahead every evening)"""
    from .games import ET
    return datetime.datetime.fromisoformat(D["at"]).astimezone(ET).date().isoformat()


def to_now(hist, D, p):
    """a team's rating history with today's value at the end, once"""
    d = at_day(D); return [list(h) for h in hist if h[0] < d] + [[d, p]]


def win_exp(net, sport):
    """expected winning percentage from a net rating (each point of net rating is worth about WINS_PER_PT wins over a season),
    kept between 10% and 90%: real teams almost never finish outside that range"""
    return max(0.10, min(0.90, 0.5 + net * WINS_PER_PT[sport] / SEASON_G[sport]))


def next_games(D, t, n=4):
    out = []
    for g in sorted(D.get("next") or [], key=lambda g: g["t"]):
        if t not in (g["h"], g["a"]) or g.get("state") not in (None, "pre"): continue
        home = g["h"] == t; o = g["a"] if home else g["h"]
        p = g.get("p"); p = (p if home else 1 - p) if p is not None else None
        if p is None: continue
        out.append((o, home, p))
        if len(out) >= n: break
    return out


def next_line(D, t, sport):
    nx = next_games(D, t)
    if not nx: return ""
    return "Next up, with BFS's win chances: " + "; ".join(f"{'vs' if h else 'at'} {Tm(D, o, sport).short if o in D['teams'] else tname(D, o)} ({pc(p, 0)})" for o, h, p in nx) + "."


def nice_date(d):
    d = pd.Timestamp(d)
    return f"{d.strftime('%B')} {d.day}"


def learn_block(sport):
    per = PER[sport]
    return {"learn": {"t": "The numbers in this piece, explained", "fold": True, "p": [
        "**Offense / defense rating**: points scored or allowed per 100 possessions. It strips out pace, so a slow team and a fast team can be compared fairly. "
        f"**Net rating** is the difference; every point of net rating is worth roughly {WINS_PER_PT[sport]} wins over a {SEASON_G[sport]}-game season.",
        "**Possessions** are estimated from the box score: field-goal attempts, minus offensive rebounds, plus turnovers, plus 0.44 times free-throw attempts.",
        "**The four factors** (Dean Oliver's) are the four ways a possession goes well or badly: shooting (effective field-goal percentage, which counts a three as "
        "1.5 makes), turnovers (per possession), offensive rebounding (the share of your own misses you get back) and free throws (made free throws per shot). "
        "Each has a defensive mirror. BFS turns each one into points per 100 possessions against the league average, so you can see which one is costing or making a team the most.",
        "**True shooting (TS%)** is points per shot attempt, counting threes and free throws properly. **Usage (USG%)** is the share of a team's possessions a player "
        "finishes with a shot, free throws or a turnover while he is on the floor (20% is an average share for a player on the floor).",
        f"**On/off** is how the team does per {per} minutes with a player on the floor minus with him on the bench, from the box score plus-minus. "
        "It is noisy, because it also carries who he plays with and against, so BFS treats it as one piece of evidence, never the whole case.",
        "**Adjusted margin** is the scoring margin with the opponents' strength (BFS Power) and home court taken out, so a stretch against good teams is not mistaken for decline."]}}


def table(cols, rows, hm=None):
    return {"table": {"cols": cols, "rows": [[str(c) for c in r] for r in rows], **({"hm": hm} if hm else {})}}


FACT_TEXT = {   # what each factor is, the plain-English problem when it is bad, and when it is good
    "Shooting (eFG%)": ("shooting", "they simply don't make enough shots", "they make their shots"),
    "Turnovers": ("ball security", "too many trips end without a shot", "they take care of the ball"),
    "Offensive rebounds": ("offensive rebounding", "they get few second chances", "they keep extending possessions with offensive rebounds"),
    "Free throws": ("getting to the line", "they don't get to the free-throw line", "they get to the free-throw line"),
    "Shot defense (opp eFG%)": ("shot defense", "opponents get good looks and make them", "opponents shoot poorly against them"),
    "Forcing turnovers": ("forcing turnovers", "they don't take the ball away", "they turn opponents over"),
    "Defensive rebounds": ("defensive rebounding", "they give up second chances", "they end possessions with the defensive rebound"),
    "Fouling (opp FT rate)": ("defending without fouling", "they send opponents to the line too often", "they defend without fouling"),
}
FIX = {   # the realistic way each problem gets better
    "Shooting (eFG%)": "Better shots help more than better shooters do in the middle of a season: more at the rim, more threes from the corners, fewer long twos.",
    "Turnovers": "It's one of the more coachable numbers in the sport: simpler reads, fewer live-ball mistakes, the ball in fewer hands.",
    "Offensive rebounds": "That's mostly a choice about how many players crash the glass, and it comes with a cost getting back on defense.",
    "Free throws": "That takes players who get to the rim, so it's hard to change without changing who has the ball.",
    "Shot defense (opp eFG%)": "That's mostly about who protects the rim and how many open threes they give up, and it's the hardest part of a defense to change in the middle of a season.",
    "Forcing turnovers": "Pressure is partly a scheme choice, so a team can get some of it back by gambling more, at the cost of easier shots behind it.",
    "Defensive rebounds": "It's one of the more fixable problems on defense: five players boxing out, and bigger lineups when it matters.",
    "Fouling (opp FT rate)": "It's mostly discipline, which makes it one of the more coachable problems a defense can have."}
FIXV = {"Shooting (eFG%)": "get better shots", "Turnovers": "take care of the ball", "Offensive rebounds": "go get more of their own misses", "Free throws": "get to the line more",
        "Shot defense (opp eFG%)": "make opponents' shots harder", "Forcing turnovers": "put more pressure on the ball", "Defensive rebounds": "finish defensive possessions with the rebound",
        "Fouling (opp FT rate)": "stop sending opponents to the line"}
FKEY = {"Shooting (eFG%)": ("efg", True), "Turnovers": ("tov", False), "Offensive rebounds": ("orb", True), "Free throws": ("ftr", True),
        "Shot defense (opp eFG%)": ("o_efg", False), "Forcing turnovers": ("o_tov", True), "Defensive rebounds": ("drb", True), "Fouling (opp FT rate)": ("o_ftr", False)}
FLAB = {"efg": "eFG%", "tov": "turnover rate", "orb": "offensive rebound rate", "ftr": "free-throw rate (made free throws per shot)", "o_efg": "opponents' eFG%",
        "o_tov": "opponents' turnover rate", "drb": "defensive rebound rate", "o_ftr": "opponents' free-throw rate"}


def fval(key, v): return n1(v, 3) if key in ("ftr", "o_ftr") else pc(v)


def factor_line(k, f, per, t, sport):
    key, hi = FKEY[k]; r, n = B.rank(per, t, key, hi)
    return f"Their {FLAB[key]} is {fval(key, f[key])}, {rk_txt(r, n, sport)}"


def mechanism(k, a, b, la="before", lb="after", me=None, sur=""):
    """what a difference in one factor looks like in words: numbers a (labelled la, e.g. 'with him') against b ('without him').
    me (the missing player's line) is passed only when the change is a decline, so his role is tied to it only then."""
    q = lambda x, y, fmt=pc: f"{fmt(x)} {la} and {fmt(y)} {lb}"
    if k == "Shooting (eFG%)":
        s = f"Their eFG% was {q(a['efg'], b['efg'])} (threes {q(a['tp'], b['tp'])}; twos {q(a['two'], b['two'])})."
        if me is not None:
            s += (f" {sur} was taking {n1(me.fga_g)} shots a game at {pc(me.ts)} true shooting, and somebody else has to take those now."
                  if me.usg >= 23 else f" {sur} wasn't a high-volume shooter ({n1(me.fga_g)} shots a game), so his own misses and makes can't explain much of that.")
        return s
    if k == "Turnovers":
        s = f"They turned it over on {q(a['tov'], b['tov'])} of possessions."
        if me is not None and me.ast_sh >= .18: s += f" He was assisting on {pc(me.ast_sh, 0)} of the team's baskets, so someone else has to run things now."
        return s
    if k == "Offensive rebounds":
        s = f"Their offensive rebound rate was {q(a['orb'], b['orb'])}."
        if me is not None and me.reb_sh >= .14: s += f" He was grabbing {pc(me.reb_sh, 0)} of their rebounds, so some of that left with him."
        return s
    if k == "Free throws":
        return f"Free throws made per shot: {q(a['ftr'], b['ftr'], lambda v: n1(v, 3))}. " + ("" if b['ftr'] < a['ftr'] else "They're getting to the rim more, or at least getting fouled more.")
    if k == "Shot defense (opp eFG%)":
        s = f"Opponents' eFG% was {q(a['o_efg'], b['o_efg'])} (threes {q(a['o_tp'], b['o_tp'])}; twos {q(a['o_two'], b['o_two'])})."
        if me is not None and me.blk_sh >= .2: s += f" He was credited with {pc(me.blk_sh, 0)} of the team's blocked shots."
        else: s += " Read the twos first: a defense has much less say in whether opponents' threes go in."
        return s
    if k == "Forcing turnovers":
        return f"They forced turnovers on {q(a['o_tov'], b['o_tov'])} of opponents' possessions."
    if k == "Defensive rebounds":
        s = f"Their defensive rebound rate was {q(a['drb'], b['drb'])}."
        if me is not None and me.reb_sh >= .14: s += f" He was pulling down {pc(me.reb_sh, 0)} of the team's rebounds."
        return s
    return f"Opponents' free throws made per shot: {q(a['o_ftr'], b['o_ftr'], lambda v: n1(v, 3))}. " + ("" if b['o_ftr'] > a['o_ftr'] else "That's free points off the board.")


def season_arc(D, t, sport, tm):
    """a line chart of BFS Power through the season and a sentence about its high and low points"""
    hist = D["teams"][t].get("hist") or []
    if len(hist) < 4: return []
    now = D["teams"][t]["P"]; pts_ = to_now(hist, D, now); d_now = at_day(D)
    hi_ = max(pts_, key=lambda h: h[1]); lo_ = min(pts_, key=lambda h: h[1])
    txt = (f"{tm.Short} peaked at {sg(hi_[1])} in BFS Power (points better than an average team) on {nice_date(hi_[0])} and bottomed out at {sg(lo_[1])} on {nice_date(lo_[0])}. "
           + (f"They're at {sg(now)} now." if lo_[0] != d_now and hi_[0] != d_now else "That low point is right now." if lo_[0] == d_now else "That high point is right now."))
    return [{"chart": {"type": "line", "title": f"{tm.Short[4:] if tm.Short.startswith('The ') else tm.Short}: BFS Power through the {D.get('slabel', '')} season",
                       "y": "points vs an average team", "series": [{"name": D["teams"][t]["s"], "color": "#" + (D["teams"][t].get("c") or "888888"),
                                                                       "pts": [[h[0], h[1]] for h in pts_]}]}},
            {"p": txt}]


def splits(D, G, sport):
    """home/road and record against teams above and below average"""
    home = G[G.home]; road = G[~G.home]
    good = G[G.opp.map(lambda o: opp_power(D, o) > 0)]; bad = G[~G.gid.isin(set(good.gid))]
    w = lambda g: rec((g.m > 0).sum(), (g.m < 0).sum())
    return {"home": (w(home), home.m.mean() if len(home) else 0, len(home)), "road": (w(road), road.m.mean() if len(road) else 0, len(road)),
            "good": (w(good), good.m.mean() if len(good) else 0, len(good)), "bad": (w(bad), bad.m.mean() if len(bad) else 0, len(bad))}


def game_log(D, rows, sport):
    return table(["Date", "Opponent", "Result", "Margin"],
                 [[nice_date(r.date), ("vs " if r.home else "at ") + tname(D, r.opp), f"{'W' if r.m > 0 else 'L'} {int(r.pts)}-{int(r.o_pts)}", sg(r.m, 0)] for r in rows.itertuples()])


def team_context(D, t, f, per, L, sport, tm):
    """one paragraph: where the team stands and what it is, from its numbers"""
    m = D["teams"][t]; pts = B.points(f, L); srt = sorted(pts.items(), key=lambda r: r[1])
    ro, n_ = B.rank(per, t, "ortg"); rd, _ = B.rank(per, t, "drtg", high=False)
    return (f"For the full picture: {tm.short} are {m['rec']} and {ordn(m['rk'])} in BFS Power, with the offense {rk_txt(ro, n_, sport)} and the defense {rk_txt(rd, n_, sport)}. "
            f"The best part of their game is {FACT_TEXT[srt[-1][0]][0]} ({sg(srt[-1][1])} points per 100 possessions against an average team) and the weakest is "
            f"{FACT_TEXT[srt[0][0]][0]} ({sg(srt[0][1])}).")


def top_scorer(P, t, gid):
    g = P[(P.team == t) & (P.gid == gid) & P.played].sort_values("pts", ascending=False)
    return (g.iloc[0]["name"], int(g.iloc[0].pts)) if len(g) else (None, 0)


def carry(v, gp, half=41):
    """how much of a team's distance from average to expect from here after gp games, when half a season (41 games) predicts the other half at
    correlation v: gp / (gp + k), with k = 41 * (1 - v) / v the number of games at which a number is half signal and half noise"""
    return gp / (gp + half * (1 - v) / v) if v and v > 0 else 0.0


def carried(key, label, sport, x=None, mu=None, fmt=None, gp=0, who="team", many=False):
    """a measured 'will it last?': the first-half to second-half correlation over the finished NBA seasons, in words, with the best guess from here"""
    v = LR("nba", key); v = LR("nbax", key) if v is None else v
    if v is None: return ""
    n = LN("nba") or 11
    s = (f"We went back through {n} finished NBA seasons and compared every {who}'s first half with its second half. For {label}, the correlation is {f2(v)}, "
         "where 1 would mean the first half tells you everything about the second and 0 would mean it tells you nothing. ")
    s += (f"So most of this should last." if v >= .6 else "So a fair part of this should last, with some drift back toward average." if v >= .45 else
          "So part of this is real, but don't expect all of it to hold." if v >= .25 else "So the first half has told you next to nothing about the second.")
    if x is not None and sport == "nba" and gp >= 15:
        s += f" From {fmt(x)} after {gp} games, with a league average of {fmt(mu)}, the best guess for the rest of the season is about {fmt(mu + carry(v, gp) * (x - mu))}."
    elif sport != "nba": s += f" (That's the NBA. We haven't measured {'college basketball' if sport == 'ncaam' else 'the WNBA'} the same way, so take it as a guide.)"
    return s


def hs(sport, pid):
    return f"https://a.espncdn.com/i/headshots/{'mens-college-basketball' if sport == 'ncaam' else sport}/players/full/{pid}.png"


def lg_true_shooting(T, teams):
    s = T[T.team.isin(teams)].sum(numeric_only=True)
    return s.pts / (2 * (s.fga + .44 * s.fta))


def prev_season(ADV, pid):
    """the player's last full season before this one: (label, TS%, USG%, BPM)"""
    if not ADV: return None
    H = ADV.get("hist") or {}; rows = (H.get("rows") or {}).get(str(pid)) or []; cols = H.get("cols") or []
    if not rows or "TS%" not in cols: return None
    cur = ADV.get("season"); ix = {c: i for i, c in enumerate(cols)}
    past = [r for r in rows if r[0] != cur and (r[ix["GP"]] or 0) >= 20 and r[ix["TS%"]]]
    if not past: return None
    r = past[-1]
    return (r[0], r[ix["TS%"]], r[ix.get("USG%", ix["TS%"])], r[ix["BPM"]] if "BPM" in ix else None)


# ------------------------------------------------------------------------------------------------ 1. without (or back)
def late_box(D, t, G):
    """has t finished a game its box scores don't show yet? Then every record counted from box scores is a game short of the standings: the story waits an hour or two.
    (Regular season only. A game's day is its Eastern date in both.)"""
    days = [g[1] for g in D.get("games") or [] if t in (g[2], g[3]) and g[4] is not None and g[5] is not None and g[7] != 1]
    if not days or not len(G): return False
    last = (pd.Timestamp("2000-01-01", tz="UTC") + pd.Timedelta(days=float(max(days)))).tz_convert("America/New_York").date()
    return last > pd.Timestamp(G.date.max()).date()


def without_story(sport, D, T, P, per, L, t, a, FAN, ADV, story, NOW):
    pid, name, kind, n_before, missed, since, first_missed, reason = a
    tm = Tm(D, t, sport); G = B.games_of(T, t)
    if late_box(D, t, G): return None
    played = set(P[(P.pid == pid) & P.played].gid)
    if kind == "out":
        w_rows = G.iloc[: len(G) - missed]; w_rows = w_rows[w_rows.gid.isin(played)]; x_rows = G.iloc[len(G) - missed:]
        b_rows = None
    else:
        st = len(G) - since - missed
        w_rows = G.iloc[:st]; w_rows = w_rows[w_rows.gid.isin(played)]; x_rows = G.iloc[st:st + missed]; b_rows = G.iloc[len(G) - since:]
    fw, fx = B.factors(w_rows), B.factors(x_rows)
    if not fw or not fx: return None
    fb = B.factors(b_rows) if b_rows is not None else None
    aw, ax = adj_margin(D, w_rows), adj_margin(D, x_rows)
    swing = ax - aw
    pw = B.players(T, P, t, sport, set(w_rows.gid)); me = pw[pw.pid == pid]
    if not len(me): return None
    me = me.iloc[0]; sur = surname(name)
    inj = None
    if FAN:
        q = next((p for p in FAN.get("players") or [] if str(p.get("id")) == pid), None)
        inj = (q or {}).get("inj")
    why = reason.lower() if reason else ""
    status = {"OUT": "listed as out", "DAY_TO_DAY": "listed as day-to-day", "INJURY_RESERVE": "on injured reserve", "SUSPENSION": "suspended"}.get(inj or "", "")
    oppw = float(np.mean([opp_power(D, o) for o in w_rows.opp])); oppx = float(np.mean([opp_power(D, o) for o in x_rows.opp]))
    sid = f"deep-{sport}-without-{t}-{pid}-{pd.Timestamp(first_missed).strftime('%Y%m%d')}-{kind}"
    worse = swing < 0
    m = D["teams"][t]
    adjd = lambda rows: [r.m + opp_power(D, r.opp) - ((D.get("model") or {}).get("hfa") or 0) * (.5 if r.home else -.5) for r in rows.itertuples()]
    pv = shuffle_p(adjd(w_rows), adjd(x_rows))          # how often a gap this big comes from shuffling the same games
    solid, lean = pv is not None and pv < .05, pv is not None and pv < .15
    fixed = fb is not None and fb["net"] > fx["net"] + 1          # did the return bring anything back?
    bl = []
    # ---- lede
    if kind == "out":
        lede = (f"{name} hasn't played since {nice_date(G.date.iloc[len(G) - missed - 1])}" + (f" ({why}, according to the box score)" if why else "")
                + (f", and he is {status}" if status else "") + ". "
                f"In {plural(len(w_rows), 'game')} with him, {tm.full} went {rec(fw['w'], fw['l'])} and outscored opponents by {n1(fw['m'])} a night" if fw["m"] >= 0 else
                f"{name} hasn't played since {nice_date(G.date.iloc[len(G) - missed - 1])}" + (f" ({why}, according to the box score)" if why else "")
                + (f", and he is {status}" if status else "") + ". "
                f"In {plural(len(w_rows), 'game')} with him, {tm.full} went {rec(fw['w'], fw['l'])} at {sg(fw['m'])} a night")
        lede += f". In the {plural(missed, 'game')} since, they are {rec(fx['w'], fx['l'])} at {sg(fx['m'])} a night."
        hook = ((f"That's a big gap for {plural(missed, 'game')}, big enough that bad luck alone doesn't explain it well. " if solid else f"{plural(missed, 'game').capitalize()} isn't much to go on, so the useful question isn't whether they've been worse. It's where, and whether that has anything to do with him. ")
                + pick(sid + "h", "Here's where the points went.", "Start with what he was doing before he went out.")
                if worse else
                pick(sid + "h", f"Better without him? It happens more often than you'd think over {plural(missed, 'game')}, and it usually doesn't mean what it looks like.",
                     f"A split like that starts arguments. Before you pick a side, look at who they played and how the shots fell."))
    else:
        lede = (f"{name} is back. He missed {plural(missed, 'game')} in a row starting {nice_date(first_missed)}" + (f" ({why}, according to the box score)" if why else "")
                + f", and {tm.full} went {rec(fx['w'], fx['l'])} without him, at {sg(fx['m'])} a night. Since he returned they are {rec(fb['w'], fb['l'])} at {sg(fb['m'])}.")
        hook = (f"So did getting him back fix it? {'Mostly' if fb['net'] >= fw['net'] - 2 else 'Some of it'}, on the early evidence." if worse and fixed else
                f"So did getting him back fix it? Not yet." if worse else
                f"They weren't worse without him, which makes this less about what he brings back and more about what changed while he was gone.")
    bl.append({"p": lede}); bl.append({"p": hook})
    bl.append({"stats": [["With him", rec(fw["w"], fw["l"]), f"{sg(fw['m'])} a game"], ["Without him", rec(fx["w"], fx["l"]), f"{sg(fx['m'])} a game"],
                         ["Net rating", f"{sg(fw['net'])} → {sg(fx['net'])}", "per 100 possessions"], ["Adjusted margin", f"{sg(aw)} → {sg(ax)}", "after schedule"]]})
    # ---- who he is
    bl.append({"h": f"What {sur} gives them"})
    line = f"{n1(me.ppg)} points, {n1(me.rpg)} rebounds and {n1(me.apg)} assists in {n1(me.mpg)} minutes a game"
    role = ("the offense ran through him" if me.usg >= 27 else "he was one of their main options" if me.usg >= 22 else "he wasn't the one they ran plays for")
    txt = f"Before the absence, {sur} was putting up {line}, on {pc(me.ts)} true shooting and {n1(me.usg)}% usage: {role}."
    shares = []
    if me.ast_sh >= .15: shares.append(f"{pc(me.ast_sh, 0)} of its assists")
    if me.reb_sh >= .13: shares.append(f"{pc(me.reb_sh, 0)} of its rebounds")
    if shares: shares[0] = shares[0].replace(" of its ", " of the team's ")
    if me.blk_sh >= .2: shares.append(f"{pc(me.blk_sh, 0)} of its blocks")
    if me.pts_sh >= .15: shares.append(f"{pc(me.pts_sh, 0)} of its points")
    if shares: txt += f" In the games he played, he accounted for {', '.join(shares[:-1]) + (' and ' if len(shares) > 1 else '') + shares[-1]}."
    bl.append({"p": txt})
    if ADV:
        q = (ADV.get("players") or {}).get(pid)
        if q and (q.get("s") or {}).get("bpm") and q["s"]["bpm"][1] is not None:
            bpm, bp = q["s"]["bpm"]
            bl.append({"p": f"His Box Plus/Minus, which rolls the box score into points per 100 possessions against an average player, is {sg(bpm)}. That's better than {round(bp)}% of qualified players"
                            + (", a star's number." if bp >= 90 else ", an above-average starter's number." if bp >= 70 else ", about average for a rotation player." if bp >= 40 else ", which is on the low side, so on paper he shouldn't be hard to replace." if worse else ", which is on the low side.")})
    # ---- how big is it
    bl.append({"h": "How big is the drop, really?" if worse else "Is the team really better without him?"})
    if (worse and oppx > oppw + 2) or (not worse and oppx < oppw - 2):
        sched = (f"Part of this is schedule. Their opponents without him averaged {sg(oppx)} in BFS Power, against {sg(oppw)} before. "
                 f"Take that and home court out and the swing is {sg(swing)} points a game.")
    else:
        sched = (f"The schedule doesn't explain it: their opponents without him averaged {sg(oppx)} in BFS Power against {sg(oppw)} before, "
                 + ("so the stretch was actually a little easier. " if oppx < oppw - .3 else "a little tougher, but not by enough to matter. " if oppx > oppw + .3 else "about the same level of competition. ")
                 + f"Adjusted for opponents and home court, they went from {sg(aw)} to {sg(ax)} a game, a swing of {sg(swing)}.")
    bl.append({"p": sched})
    dn = fx["net"] - fw["net"]; ew, ex = win_exp(fw["net"], sport), win_exp(fx["net"], sport)
    bl.append({"p": f"In rating terms, the offense went from {n1(fw['ortg'])} to {n1(fx['ortg'])} points per 100 possessions and the defense from {n1(fw['drtg'])} to {n1(fx['drtg'])} allowed. "
                    f"Net rating moved {sg(dn)}" + (", but that's before accounting for who they played." if abs(oppx - oppw) > 3 else ".")
                    + (f" Stretched over a full season, the 'with' version plays like a {pc(ew, 0)} team and the 'without' version like a {pc(ex, 0)} team, "
                       f"roughly {round(ew * SEASON_G[sport])} wins against {round(ex * SEASON_G[sport])}." if sport != "ncaam" and round(ew * SEASON_G[sport]) != round(ex * SEASON_G[sport]) else "")
                    })
    if pv is not None:
        bl.append({"p": f"Could it be chance? We put all {len(w_rows) + len(x_rows)} of those games in a hat, adjusted for opponent and home court, and drew out groups of {len(x_rows)} at random, thousands of times. A gap this big came up {chance(pv)}. "
                        + (f"That's hard to call luck, though it can't say how much of it is {sur} and how much is everything else that happened in those weeks." if solid else
                           "That leans toward something real without proving it." if lean else
                           f"So the results alone don't show that {tm.short} are a different team without {sur}. Any one team can look this different over {plural(len(x_rows), 'game')}.")})
    bl.append({"h": "The games"})
    bl.append(game_log(D, x_rows, sport))
    close_l = x_rows[(x_rows.m < 0) & (x_rows.m >= -B.CLOSE[sport])]; blow_l = x_rows[x_rows.m <= -15]
    if worse:
        bl.append({"p": (f"{plural(len(close_l), 'loss', 'losses')} came by {B.CLOSE[sport]} or fewer, " if len(close_l) else "None of the losses were close, ")
                        + (f"and {plural(len(blow_l), 'was', 'were')} by 15 or more." if len(blow_l) else "and it wasn't a blowout." if int((x_rows.m < 0).sum()) == 1 else "and none of them was a blowout.")
                        + (" They were outplayed in those, not unlucky." if len(blow_l) >= len(close_l) and len(blow_l) else " So the record is a bit harsher than the play." if len(close_l) > len(blow_l) else "")})
    # ---- where it shows up
    pw_, px_ = B.points(fw, L), B.points(fx, L)
    ch = sorted(((k, px_[k] - pw_[k]) for k in pw_), key=lambda r: r[1])
    mx = max(abs(x[1]) for x in ch)
    bl.append({"h": "Where it shows up"})
    if abs(oppx - oppw) > 3: bl.append({"p": f"Nothing below is adjusted for opponents, and they were {'better' if oppx > oppw else 'weaker'} without him, so some of every {'drop' if worse else 'gain'} here is the schedule."})
    bl.append({"chart": {"type": "cbar", "title": f"What changed without {sur}: each factor, in points per 100 possessions", "d": 1,
                         "rows": [{"k": k, "v": fl(v), "hi": abs(v) == mx} for k, v in ch],
                         "note": "Positive: that part of the game got better without him. Negative: it got worse. The four factors on each end, valued in points against the league average."}})
    k, v = ch[0] if worse else ch[-1]
    bl.append({"p": f"The biggest single change is **{FACT_TEXT[k][0]}**, worth {sg(v)} points per 100 possessions. " + mechanism(k, fw, fx, 'with him', 'without', me if worse else None, sur)})
    k2, v2 = ch[1] if worse else ch[-2]
    if abs(v2) >= 1.0:
        bl.append({"p": f"Second is {FACT_TEXT[k2][0]} ({sg(v2)}). " + mechanism(k2, fw, fx, 'with him', 'without', me if worse else None, sur)})
    held = [x for x in (ch[::-1] if worse else ch) if (x[1] > 0.8 if worse else x[1] < -0.8)]
    if held:
        bl.append({"p": f"Not everything got {'worse' if worse else 'better'}: {FACT_TEXT[held[0][0]][0]} went the other way, by {n1(abs(held[0][1]))} points per 100. "
                        + ("Without that, the numbers would look worse still." if worse else "")})
    # ---- style
    bl.append({"h": "How they play now"})
    st_ = [f"They're playing at {n1(fx['pace'])} possessions a game without him, against {n1(fw['pace'])} with him"]
    if abs(fx["tpar"] - fw["tpar"]) >= .02: st_.append(f"{pc(fx['tpar'])} of their shots are threes now, against {pc(fw['tpar'])} before")
    if abs(fx["paint"] - fw["paint"]) >= 3: st_.append(f"their paint margin has gone from {sg(fw['paint'])} to {sg(fx['paint'])} a game")
    if abs(fx["fb"] - fw["fb"]) >= 2: st_.append(f"their fast-break margin from {sg(fw['fb'])} to {sg(fx['fb'])}")
    bl.append({"p": "; ".join(st_) + ". " + ("They've changed how they play, not only who plays." if len(st_) >= 3 else "Otherwise the style is about the same." if len(st_) == 1 else "")})
    # ---- who absorbed it
    px = B.players(T, P, t, sport, set(x_rows.gid))
    both = pw.merge(px, on="pid", suffixes=("_w", "_x"))
    both = both[(both.g_x >= max(2, len(x_rows) // 2)) & (both.pid != pid)]
    both = both[(both.g_w * both.tsa_g_w >= 15) & (both.g_x * both.tsa_g_x >= 10)]   # enough shots on both sides to compare efficiency
    if len(both):
        both["dmin"] = both.mpg_x - both.mpg_w; both["dpts"] = both.ppg_x - both.ppg_w
        top = both.sort_values("dmin", ascending=False).head(5)
        bl.append({"h": "Who has taken his minutes"})
        bl.append(table(["Player", "Minutes", "Points", "Usage", "TS%"],
                        [[r.name_w, f"{n1(r.mpg_w)} → {n1(r.mpg_x)}", f"{n1(r.ppg_w)} → {n1(r.ppg_x)}", f"{n1(r.usg_w)}% → {n1(r.usg_x)}%",
                          f"{pc(r.ts_w)} → {pc(r.ts_x)}" if not (math.isnan(r.ts_w) or math.isnan(r.ts_x)) else "-"] for r in top.itertuples()]))
        up = both.sort_values("dpts", ascending=False).iloc[0]
        lgts = lg_true_shooting(T, set(per))
        txt = f"Someone has to take {poss_(sur)} {n1(me.mpg)} minutes and his shots. "
        txt += (f"The biggest beneficiary has been {up.name_w}: up {n1(up.dpts)} points a game, " + (f"with his usage going from {n1(up.usg_w)}% to {n1(up.usg_x)}%" if up.usg_x > up.usg_w + 1.5 else
                                                                                                f"mostly from playing more, since his usage has hardly moved ({n1(up.usg_x)}%)" if up.usg_x > up.usg_w - 1.5 else f"even with a smaller share of the offense while he's out there ({n1(up.usg_w)}% usage to {n1(up.usg_x)}%)")
                + (f", and he has stayed efficient ({pc(up.ts_x)} true shooting against a league average of {pc(lgts)})." if up.ts_x >= lgts else
                   f", but at {pc(up.ts_x)} true shooting (league average {pc(lgts)}), it hasn't been efficient scoring."))
        bl.append({"p": txt})
        strug = both[(both.usg_x > both.usg_w + 3) & (both.ts_x < both.ts_w - .04) & (both.pid != up.pid)]
        if len(strug):
            s0 = strug.iloc[0]
            bl.append({"p": f"The flip side: {s0.name_w} has been asked to do more ({n1(s0.usg_w)}% → {n1(s0.usg_x)}% usage) and his efficiency has dropped from {pc(s0.ts_w)} to {pc(s0.ts_x)}. "
                            "That's the usual trade when a role grows overnight. The extra shots are the harder ones."})
        # who took his starting spot
        sw = P[(P.team == t) & P.starter & P.gid.isin(set(x_rows.gid))].groupby("name").gid.nunique()
        sb = P[(P.team == t) & P.starter & P.gid.isin(set(w_rows.gid))].groupby("name").gid.nunique()
        newst = [(nmx, c) for nmx, c in sw.items() if c >= max(2, len(x_rows) // 2) and sb.get(nmx, 0) <= .3 * len(w_rows)]
        if me.gs >= .6 * me.g and newst:
            nmx, c = max(newst, key=lambda r: r[1])
            bl.append({"p": f"The lineup change: {nmx} has started {('all ' + str(c) + ' games') if c == len(x_rows) else plural(c, 'game') + ' of the ' + str(len(x_rows))} without {sur}, after starting {'none' if not sb.get(nmx, 0) else int(sb.get(nmx, 0))} of the games with him. "
                            + ""})
        # fantasy angle
        fan = both[(both.dmin >= 4)].sort_values("dmin", ascending=False).head(3)
        if len(fan):
            ownf = {}
            if FAN: ownf = {str(p.get("id")): p.get("own") for p in FAN.get("players") or []}
            bl.append({"h": "The fantasy angle"})
            bl.append({"p": "Minutes drive fantasy value more than anything else, and these are the players whose minutes have jumped: "
                            + "; ".join(f"{r.name_w} ({n1(r.mpg_w)} → {n1(r.mpg_x)} minutes, {n1(r.ppg_w)} → {n1(r.ppg_x)} points, {n1(r.rpg_w)} → {n1(r.rpg_x)} rebounds, {n1(r.apg_w)} → {n1(r.apg_x)} assists"
                                        + (f"; rostered in {n1(ownf[r.pid], 0)}% of ESPN leagues" if ownf.get(r.pid) is not None else "") + ")" for r in fan.itertuples())
                            + f". {'Those minutes go away when ' + sur + ' returns, so treat them as short-term pickups.' if kind == 'out' else 'With ' + sur + ' back, expect those minutes to shrink.'}"})
    # ---- on/off before
    if "onoff" in me and not math.isnan(me.get("onoff", float("nan"))):
        bl.append({"h": "What the plus-minus said before"})
        bl.append({"p": f"There's an earlier clue, from the games he did play. With {sur} on the floor, {tm.short} were {sg(me.on)} per {PER[sport]} minutes; "
                        f"with him on the bench in those same games, {sg(me.off)}. That's an on/off of {sg(me.onoff)}, "
                        + ("a big gap, and it points the same way as the games he has missed." if me.onoff >= 6 and worse else
                           "a big gap in his favor, which is the opposite of what the games without him say. When two small samples disagree, trust neither too much." if me.onoff >= 6 else
                           "a gap in his favor, but a smaller one than the drop since he went out. That's another hint that something besides his absence is going on." if me.onoff > 0 and worse else
                           "positive but modest." if me.onoff > 0 else
                           "negative: they were fine when he sat. That's a hint the drop isn't only about him." if worse else
                           "negative, which fits with the team holding up without him.")})
    # ---- good news / bad news
    bl.append({"h": "The good news and the bad news"})
    good, bad = [], []
    conc = (abs(ch[0][1]) + abs(ch[1][1])) / max(sum(abs(x[1]) for x in ch), 1e-9) if worse else 0
    if kind == "out":
        if worse:
            if conc >= .55: good.append(f"most of the change is in two places, {FACT_TEXT[ch[0][0]][0]} and {FACT_TEXT[ch[1][0]][0]}, and the rest of their game looks about the same")
            else: good.append("no one part of their game has collapsed. They're a little worse at most things, which is what happens when good minutes go to a lesser player")
            if fx["m"] > -B.CLOSE[sport] - 1 and fx["l"] > fx["w"]: good.append(f"they haven't been blown out: the average margin without him is {sg(fx['m'])}, so the record could easily look better than it does")
            bad.append(f"they're {m['rec']}, and those losses count the same whoever was missing")
            if oppx <= oppw: bad.append("the schedule without him wasn't harder than before, so that's no excuse")
        else:
            good.append(f"they've gone {rec(fx['w'], fx['l'])} without him, and there's no rush to bring him back early")
            bad.append("splits like this tend to shrink as the games pile up, so don't expect them to keep it up at this level")
    else:
        cmp_ = f"since he came back they're {rec(fb['w'], fb['l'])} with a {sg(fb['net'])} net rating, against {sg(fx['net'])} while he was out"
        if fixed: good.append(cmp_); bad.append(f"it's only been {plural(since, 'game')}" + (f", and the {plural(fx['l'], 'loss', 'losses')} while he was out {'stay' if fx['l'] != 1 else 'stays'} on the record" if fx["l"] else ""))
        else:
            good.append((f"they went {rec(fx['w'], fx['l'])} without him, so the rest of the roster can hold its own" if fx["w"] >= fx["l"] else f"he's healthy, and {plural(since, 'game')} is too few to judge the return"))
            bad.append(cmp_)
    bl.append({"p": "**The good:** " + "; ".join(good) + "."})
    bl.append({"p": "**The bad:** " + "; ".join(bad) + "."})
    # ---- next
    nl = next_line(D, t, sport)
    if nl:
        bl.append({"h": "What comes next"})
        bl.append({"p": (f"{name} is {status}. " if status and kind == "out" else "") + nl
                        + (f" Those chances only know about his absence through recent results, so if {sur} returns, nudge them up." if kind == "out" and worse else "")})
    bl.append({"p": team_context(D, t, B.factors(G), per, L, sport, tm)})
    bl.append({"h": "Bottom line"})
    k0 = ch[0][0]; key0 = FKEY[k0][0]
    if kind == "out":
        bl.append({"p": ((f"{tm.Short} have been {n1(-swing)} points a game worse without {sur}, allowing for opponents and home court")
                         + (f", and {FACT_TEXT[k0][0]} is the biggest part of it. " if lean else f", which isn't enough games or enough of a gap to pin on him. The part that changed most is {FACT_TEXT[k0][0]}. ")
                         + f"That's the number to watch until he's back: their {FLAB[key0]} was {fval(key0, fw[key0])} with him and is {fval(key0, fx[key0])} without.")
                        if worse else
                        f"{tm.Short} have been {n1(swing)} points a game better without {sur}, allowing for opponents and home court. " + ("That's more than chance usually produces, so it's worth asking what they're doing differently." if lean else "Over this few games that's well within what chance produces, so it's no reason to think they're better off.")})
    else:
        bl.append({"p": f"{tm.Short} were {sg(fw['net'])} per 100 possessions before {sur} went out, {sg(fx['net'])} without him, and {sg(fb['net'])} in the {plural(since, 'game')} since. "
                        + ("The first and last of those look alike, which is the best sign they could have asked for." if abs(fb["net"] - fw["net"]) < 3 and worse else "They're moving back in the right direction." if fixed else "Having him back hasn't changed the results yet.")})
    bl.append(learn_block(sport))
    nm_ = tm.Full if sport == "ncaam" else tm.Short
    if kind == "out" and worse:
        title = pick(sid + "t", f"{nm_} without {name}: where the points went", f"What's changed for {tm.short} since {name} went out",
                     f"{nm_} are {rec(fx['w'], fx['l'])} without {name}. What's different?")
    elif kind == "out":
        title = pick(sid + "t", f"{nm_} have been better without {name}. Is that real?", f"{nm_} are {rec(fx['w'], fx['l'])} without {name}. Should anyone read into it?")
    else:
        title = (pick(sid + "t", f"{name} is back. Has it fixed {tm.short}?", f"{tm.Short if sport != 'ncaam' else tm.Full} with, without and with {name} again") if worse else f"{name} is back with a team that got by without him")
    dek = (f"{rec(fw['w'], fw['l'])} with him, {rec(fx['w'], fx['l'])} without. The four factors, who took his minutes, his on/off, the schedule and what comes next."
           if kind == "out" else f"{rec(fx['w'], fx['l'])} without him, {rec(fb['w'], fb['l'])} since he returned. What changed, and what still needs fixing.")
    s = story(sid, sport, "deep", title, dek, bl, team=t, sub="without", player={"id": pid, "n": name, "hs": hs(sport, pid)})
    if len(x_rows) < 4 or (pv or 0) > .5 or abs(swing) < 3: return None          # nothing really changed: there's no story in it
    s["score"] = max(.35, 1.25 - 2 * (pv or 0)) * abs(swing) * min(1, len(x_rows) / 5) ** .5 * (1 + me.mpg / 40) * (1 if worse or kind == "back" else (0.7 if len(x_rows) >= 6 else 0))
    return s


# ------------------------------------------------------------------------------------------------ 2. diagnosis
def coach_evidence(sport, D, T, P, per, t, G):
    N = len(per); big = B.BIG_LEAD[sport]
    lost_leads = G[(G.m < 0) & (G.lead >= big)]
    ll_all = {tt: int(((g.m < 0) & (g.lead >= big)).sum()) for tt, g in T[T.team.isin(per)].groupby("team")}
    ll_rank = 1 + sum(1 for v in ll_all.values() if v > len(lost_leads))
    close = G[G.m.abs() <= B.CLOSE[sport]]; cw = int((close.m > 0).sum())
    rt, _ = B.rank(per, t, "tov", high=False); rf, _ = B.rank(per, t, "o_ftr", high=False)
    nl, top, starts = B.lineups(P, t)
    flags, fine = [], []
    if len(lost_leads) >= 3 and ll_rank <= max(3, N // 8):
        flags.append(("leads", f"they've lost {plural(len(lost_leads), 'game')} after leading by {big} or more, {'the most' if ll_rank == 1 else ordn(ll_rank) + '-most'} in {LEAGUE[sport]}"))
    elif len(lost_leads) == 0 and len(G[G.lead >= big]) >= 5:
        fine.append(("leads", f"they haven't lost a single one of the {len(G[G.lead >= big])} games in which they led by {big} or more"))
    if len(close) >= 5:
        if cw / len(close) <= .35: flags.append(("close", f"they're {rec(cw, len(close) - cw)} in games decided by {B.CLOSE[sport]} or fewer"))
        elif cw / len(close) >= .65: fine.append(("close", f"they're {rec(cw, len(close) - cw)} in games decided by {B.CLOSE[sport]} or fewer"))
    if rt > N * .75: flags.append(("tov", f"they're {ordn(rt)} of {N} in turnover rate, the kind of carelessness a staff is expected to coach out"))
    elif rt <= N * .2: fine.append(("tov", f"they take care of the ball ({ordn(rt)} of {N} in turnover rate)"))
    if rf > N * .75: flags.append(("fouls", f"they foul a lot ({ordn(rf)} of {N} in opponents' free throws per shot)"))
    elif rf <= N * .2: fine.append(("fouls", f"they defend without fouling ({ordn(rf)} of {N} in opponents' free throws per shot)"))
    return {"flags": flags, "fine": fine, "lost": lost_leads, "close": (cw, len(close)), "lineups": (nl, top, starts)}


def diagnosis_story(sport, D, T, P, per, L, t, ADV, FAN, story, NOW, mode):
    """mode 'bad': why a team is struggling (or sliding); 'good': why a team is winning (or surging)"""
    tm = Tm(D, t, sport); m = D["teams"][t]; f = per[t]; G = B.games_of(T, t)
    if len(G) < 10: return None
    N = len(per); good = mode == "good"
    mid = good and (f["net"] < 2.5 or m["w"] < m["l"])      # an ordinary team on a hot run, not a good team yet
    sid = f"deep-{sport}-diag-{t}-{NOW.strftime('%Y%m%d')}"
    last10 = B.factors(G.tail(10))
    ro, n_ = B.rank(per, t, "ortg"); rd, _ = B.rank(per, t, "drtg", high=False); rn, _ = B.rank(per, t, "net")
    hist = m.get("hist") or []
    then = next((h for h in reversed(hist) if (pd.Timestamp(NOW.date()) - pd.Timestamp(h[0])).days >= 25), hist[0] if hist else None)
    bl = []
    trend = ""
    if then:
        d_ = m["P"] - then[1]
        if abs(d_) >= 1.5: trend = f" Since {nice_date(then[0])}, their BFS Power has moved {sg(d_)} points."
    bl.append({"p": f"{tm.Full} are {m['rec']}, {'outscoring' if m['mov'] > 0 else 'outscored by' if m['mov'] < 0 else 'level with'} opponents{' by' if m['mov'] > 0 else ''} {n1(abs(m['mov']))} a game, and {ordn(m['rk'])} in BFS Power. Their last ten: {m['l10']}.{trend}"})
    s0_ = sorted(B.points(f, L).items(), key=lambda r_: r_[1]); lo_k, lo_v = s0_[0]; hi_k, hi_v = s0_[-1]
    bl.append({"p": (f"The short version: the biggest hole is {FACT_TEXT[lo_k][0]}, which costs them {n1(-lo_v)} points per 100 possessions against an average team. "
                     + pick(sid + "h", "It isn't the only one, so here's the rest, with a verdict at the end.", "The long version covers the players, the staff, the injuries and the luck too.") if not good and lo_v < -1 else
                     f"There's no single hole that explains it, which is what makes them hard to read. Here's what the numbers say about each part." if not good else
                     f"The last few weeks have been good. Whether they mean anything is a different question, and it's the one worth answering." if mid else
                     f"The short version: {FACT_TEXT[hi_k][0]} is what sets them apart, worth {n1(hi_v)} points per 100 possessions against an average team. "
                     + pick(sid + "h", "Here's the rest of it, including the parts that should worry their fans.", "The rest is about who's behind it and what could go wrong."))})
    bl.append({"stats": [["Offense", n1(f["ortg"]), rk_txt(ro, n_, sport)], ["Defense", n1(f["drtg"]), rk_txt(rd, n_, sport)],
                         ["Net rating", sg(f["net"]), rk_txt(rn, n_, sport)], ["Last 10 net", sg(last10["net"]), rec(last10["w"], last10["l"])]]})
    # ---- how they got here
    bl.append({"h": "How they got here"})
    bl += season_arc(D, t, sport, tm)
    sp = splits(D, G, sport)
    if any(g_[7] == 2 and t in (g_[2], g_[3]) for g_ in D["games"]): bl.append({"p": f"One thing about the records below: they count the Cup final, a game the league leaves out of its standings, so they add up to one more than {m['rec']}."})
    bl.append({"p": f"At home they're {sp['home'][0]} ({sg(sp['home'][1])} a game); on the road, {sp['road'][0]} ({sg(sp['road'][1])}). "
                    f"Against teams that are above average in BFS Power they're {sp['good'][0]} ({sg(sp['good'][1])}), and against the rest {sp['bad'][0]} ({sg(sp['bad'][1])}). "
                    + (("The road record is a big part of the problem." if sp["road"][1] < sp["home"][1] - 6 and sp["road"][1] < 0 and sp["road"][2] >= 3 else "")
                       + (" They're not just losing to good teams; they're losing to everybody." if sp["bad"][1] < 0 else
                          " They're mostly losing to good teams, which is less alarming than it sounds." if sp["bad"][1] > 3 and int(sp["good"][0].split("-")[1]) > 2 * int(sp["bad"][0].split("-")[1]) else "")
                       if not good else
                       (" They're beating good teams too, which is the real test." if sp["good"][1] > 2 else " The record leans on beating weaker teams; the good ones have been a tougher ask." if sp["good"][1] < 0 else ""))})
    # ---- offense or defense
    bl.append({"h": "Offense or defense?"})
    og, dg = f["ortg"] - L["ortg"], L["drtg"] - f["drtg"]
    if not good:
        side = "offense" if og < dg else "defense"
        main = ("It's both." if og < -2 and dg < -2 else
                "Neither, over the whole season: both ends are above average, so whatever's wrong is recent." if og >= 0 and dg >= 0 else
                f"Mostly the {side}." if abs(og - dg) > 2 else "A bit of both.")
    else:
        side = "offense" if og > dg else "defense"
        main = ("Both ends." if og > 2 and dg > 2 else "Neither stands out: over the full season they're close to average at both ends." if abs(og) < 1.5 and abs(dg) < 1.5 else f"Mostly the {side}.")
    bl.append({"p": f"{main} {tm.Short} score {n1(f['ortg'])} points per 100 possessions ({sg(og)} against the league average of {n1(L['ortg'])}) and allow {n1(f['drtg'])} "
                    f"({sg(dg)} on that end, counting fewer points allowed as a plus). They play at {n1(f['pace'])} possessions a game, "
                    f"{'one of the faster paces around' if f['pace'] > L['pace'] + 2 else 'one of the slower paces around' if f['pace'] < L['pace'] - 2 else 'about league-average pace'}."})
    if abs(last10["net"] - f["net"]) >= 4:
        lo = last10["ortg"] - f["ortg"]; ld = f["drtg"] - last10["drtg"]
        bl.append({"p": f"Over the last ten games their net rating is {sg(last10['net'])}, against {sg(f['net'])} for the season, and the "
                        + (f"offense is what moved: {n1(last10['ortg'])} points per 100 lately." if abs(lo) > abs(ld) else f"defense is what moved: {n1(last10['drtg'])} allowed per 100 lately.")
                        + (f" It's tempting to say the last ten are who they really are. They aren't, usually. Over {LN('nbax') or 11} NBA seasons, a team's most recent ten games said no more about the rest of its season than any other ten did, "
                           "so the full-season number is the better guide." if sport == "nba" and (LASTS.get("nbax") or {}).get("form") else "")})
    # ---- four factors
    pts = B.points(f, L)
    bl.append({"h": "Where the points come from (and where they go)"})
    srt = sorted(pts.items(), key=lambda r: r[1]); tot = sum(pts.values())
    real = f['net'] - L['net']; gap = abs(tot - real)
    bl.append({"chart": {"type": "waterfall", "title": f"{tm.place}: how the four factors on both ends add up, points per 100 possessions vs the league",
                         "rows": [{"k": k, "v": fl(v)} for k, v in pts.items()], "total": fl(tot), "totalLabel": "The eight together",
                         "actual": fl(real), "actualLabel": "Actual net",
                         "note": "Each bar starts where the one above it ended. The first four are the offense, the last four the defense; positive helps the team, against an average team. "
                                 "The dashed line is their real net rating against the league average."}})
    bl.append({"p": f"Add the eight up and you get {sg(tot)} points per 100 possessions, against an actual net rating of {sg(real)} relative to the league average. "
                    + ("The two line up closely, so the factors explain nearly all of it." if gap <= 1.5 else
                       f"The factors don't add up exactly (they miss by {n1(gap)}), because they leave out things like free-throw shooting on and-ones and late-game fouling, but they still show where the points go." if (tot > 0) == (real > 0) else
                       f"Here the factors miss by {n1(gap)}, which happens when close games or garbage time skew the margin, so read them as a guide to where the team is strong and weak rather than an exact accounting.")})
    lead = srt[:2] if not good else srt[::-1][:2]
    for k, v in lead:
        if (v < -0.8 and not good) or (v > 0.8 and good):
            extra = ""
            if k == "Shooting (eFG%)": extra = f" Broken down: {pc(f['tp'])} on threes ({n1(f['tpa_g'])} attempts a game, {pc(f['tpar'])} of their shots) and {pc(f['two'])} on twos."
            if k == "Shot defense (opp eFG%)": extra = f" Opponents hit {pc(f['o_tp'])} of their threes and {pc(f['o_two'])} of their twos against them."
            if k == "Turnovers": extra = f" That's {n1(f['tov'] * f['pace'])} turnovers a game."
            if k == "Forcing turnovers": extra = f" That's {n1(f['o_tov'] * f['pace'])} takeaways a game, and {sg(f['ptov'])} points a game off turnovers against opponents."
            bl.append({"p": f"**{cap(FACT_TEXT[k][0])}** ({sg(v)} per 100): {FACT_TEXT[k][1] if v < 0 else FACT_TEXT[k][2]}. {factor_line(k, f, per, t, sport)}.{extra}"})
    if not good:
        k, v = srt[-1]
        bl.append({"p": (f"It isn't all bad. They're good at **{FACT_TEXT[k][0]}** ({sg(v)} per 100): {FACT_TEXT[k][2]}. {factor_line(k, f, per, t, sport)}." if v > 1.5 else
                         f"There isn't much they do well. Their best factor is {FACT_TEXT[k][0]}, and even that is only {sg(v)} per 100 better than an average team." if v > 0.2 else
                         f"There isn't one thing they do well: their best factor, {FACT_TEXT[k][0]}, is {sg(v)} per 100 against an average team.")})
    else:
        k, v = srt[0]
        bl.append({"p": (f"The weak spot: **{FACT_TEXT[k][0]}** ({sg(v)} per 100). {factor_line(k, f, per, t, sport)}. "
                         + ("" if mid or sport == "ncaam" else "In a playoff series the other team gets a week to work on that.")
                         if v < -0.5 else f"There's no real hole: their weakest factor, {FACT_TEXT[k][0]}, is still {sg(v)} per 100 against an average team.")})
    # ---- players
    pl = B.players(T, P, t, sport)
    rot = pl[(pl.g >= max(4, .4 * len(G))) & (pl.mpg >= 15)].head(9)
    blame = []
    lgts = lg_true_shooting(T, set(per))
    if len(rot):
        bl.append({"h": "Is it a player problem?" if not good else "Who's driving it"})
        has_pm = "onoff" in rot.columns and rot.onoff.notna().any()
        bl.append(table(["Player", "Min", "Pts", "TS%", "Usage"] + (["On/off"] if has_pm else []),
                        [[r.name, n1(r.mpg), n1(r.ppg), pc(r.ts) if not math.isnan(r.ts) else "-", f"{n1(r.usg)}%"] +
                         ([sg(r.onoff) if not math.isnan(r.onoff) else "-"] if has_pm else []) for r in rot.itertuples()]))
        star = rot.sort_values("usg", ascending=False).iloc[0]
        txt = f"The offense runs through {star['name']}: {n1(star.usg)}% usage, {n1(star.ppg)} points a game on {pc(star.ts)} true shooting. "
        if star.ts < lgts - .03:
            txt += (f"That's well below the league's {pc(lgts)}, and when your highest-usage player is inefficient, every possession he finishes costs you. "
                    f"At league-average efficiency, the {n1(star.tsa_g)} true shooting attempts he uses a game (shots plus free-throw trips) would be worth about {n1((lgts - star.ts) * 2 * star.tsa_g)} more points a game. ")
            blame.append(("player", star["name"], (lgts - star.ts) * 2 * star.tsa_g))
        elif star.ts > lgts + .03:
            txt += f"That's well above the league's {pc(lgts)}, and that's a lot of good possessions, because nobody on the team finishes more of them. "
        else:
            txt += f"That's right around the league's {pc(lgts)}. "
        prev = prev_season(ADV, star.pid)
        if prev and star.g >= 10 and abs(star.ts - prev[1]) >= .03:
            txt += f"It's also {'a real drop' if star.ts < prev[1] else 'a real jump'} from his {prev[0]} season ({pc(prev[1])} true shooting). "
            if star.ts < prev[1] and not good: blame.append(("decline", star["name"], (prev[1] - star.ts) * 2 * star.tsa_g))
        bl.append({"p": txt.strip()})
        eff = rot[(rot.mpg >= 20) & (rot.pid != star.pid)].sort_values("ts", ascending=False)
        if len(eff) >= 2:
            b0, w0 = eff.iloc[0], eff.iloc[-1]
            bl.append({"p": f"Among the other regulars, {b0['name']} has been the most efficient ({pc(b0.ts)} true shooting on {n1(b0.ppg)} points a game) and {w0['name']} the least ({pc(w0.ts)})."
                            + (f" {surname(b0['name'])} at {n1(b0.usg)}% usage is a fair argument for giving him more of the offense." if b0.ts > lgts + .04 and b0.usg < 20 else "")})
        if has_pm:
            ok = rot[rot.onoff.notna() & (rot.off_min >= 100)]
            if len(ok) >= 3:
                lo, hi = ok.sort_values("onoff").iloc[0], ok.sort_values("onoff").iloc[-1]
                bl.append({"p": f"Then there's the plus-minus. {tm.Short} are at their best with **{hi['name']}** on the floor: they're {sg(hi.on)} per {PER[sport]} minutes with him, {n1(abs(hi.onoff))} points {'better' if hi.onoff >= 0 else 'worse'} than when he sits. "
                                f"The weakest on/off belongs to **{lo['name']}**: {sg(lo.on)} per {PER[sport]} minutes with him on the floor, {n1(abs(lo.onoff))} points {'worse' if lo.onoff < 0 else 'better'} than when he's off. "
                                + (f"On/off is noisy, because it depends on who a player shares the floor with, but a gap of {n1(abs(lo.onoff))} points over {n1(lo.mpg)} minutes a game is worth asking about." if lo.onoff <= -6 else
                                   "Nobody in the rotation stands out as a drag on the rest, so this isn't one player's fault.")})
                if lo.onoff <= -6: blame.append(("onoff", lo["name"], -lo.onoff * lo.mpg / PER[sport] / 2))
    # ---- coaching
    ce = coach_evidence(sport, D, T, P, per, t, G)
    flags, fine = ce["flags"], ce["fine"]
    bl.append({"h": "Is it the coach?" if not good else "What about the coaching?" if mid else "How much credit does the coach get?"})
    bl.append({"p": "A box score can't show play calls, matchups or practice. It can show what a staff controls most directly: leads, close games, turnovers, fouls and how settled the rotation is."})
    txt = ""
    if flags: txt += "The red flags: " + "; ".join(x[1] for x in flags) + ". "
    if fine: txt += ("In the staff's favor: " if flags else "On those, the evidence is good: ") + "; ".join(x[1] for x in fine) + ". "
    if not flags and not fine: txt += "On all of those, they're unremarkable: nothing that points at the bench as either the main problem or the main reason for success. "
    nl, top, starts = ce["lineups"]
    gl_ = B.games_lost(T, P, t, sport); tot_missed = sum(x[1] for x in gl_)
    if starts:
        txt += (f"They've started the same five in all {starts} games." if nl == 1 else
                f"They've used {nl} different starting fives in {starts} games, the most common one {plural(top, 'time')}" + (", much of it forced by injuries." if tot_missed >= 15 and nl >= 8 else "."))
    bl.append({"p": txt.strip()})
    keys = {x[0] for x in flags}; nlost = len(ce["lost"])
    if nlost >= 2 and "leads" not in keys: bl[-1]["p"] += f" They've also lost {plural(nlost, 'game')} they once led by {B.BIG_LEAD[sport]} or more. That's not unusual for this point of the season, but it's {plural(nlost, 'win')} they had in hand."
    if not good:
        if "leads" in keys or "close" in keys:
            v = "there's something to ask about, but don't fire anyone over it. " + (f"Blown leads and close losses look like bad coaching, yet over {LN('nbax') or 11} NBA seasons they hardly carried over from the first half to the second (correlations of {f2(LR('nbax', 'blown'))} and {f2(LR('nbax', 'close'))}). If they were mostly the coach, they'd keep happening." if LR("nbax", "blown") is not None else "Some of it is luck.")
        elif flags:
            hab = " and ".join({"tov": "turnovers", "fouls": "fouling"}[x[0]] for x in flags if x[0] in ("tov", "fouls"))
            many = ' and ' in hab or hab.endswith('s')
            v = f"a partial case. {cap(hab)} {'are habits' if ' and ' in hab else 'are a habit' if many else 'is a habit'} a staff owns, but {'they don' if many else 'it doesn'}'t explain a record like this on {'their' if many else 'its'} own; the bigger problems are elsewhere."
        else:
            v = "nothing here points at them. On these numbers it's about the players and the shots."
    else:
        v = ("good. They do well in the areas a staff has the most say in." if len(fine) >= 2 and nlost < 3 else
             ("solid. Nothing here suggests the coaching is the problem." if mid else "solid. Nothing here suggests the coaching is holding a good roster back.") if not flags else
             "mixed. A couple of habits are worth cleaning up before the games get tighter.")
    bl.append({"p": "Verdict on the staff: " + v})
    if len(ce["lost"]):
        bl.append(table(["Date", "Opponent", "Biggest lead", "Final"],
                        [[nice_date(r.date), tname(D, r.opp), str(int(r.lead)), f"L {int(r.pts)}-{int(r.o_pts)}"] for r in ce["lost"].tail(6).itertuples()]))
    # ---- health
    bl.append({"h": "Health"})
    if gl_:
        bl.append({"p": f"Regulars have missed {plural(tot_missed, 'game')} between them this season" + (". The biggest absences: " if len(gl_) > 1 else ", all of them the same player: ")
                        + "; ".join(f"{x[0]} ({plural(x[1], 'game')}, {n1(x[3])} points a game when he plays)" for x in gl_[:3]) + ". "
                        + ("That's a lot of missing players, and it has to count as one of the reasons." if tot_missed >= 20 else
                           "That's some, not a lot, so health isn't a big part of this." if tot_missed >= 6 else
                           "That's very little. Whatever is going on, it isn't injuries.")})
    else:
        bl.append({"p": "Their regulars have barely missed a game. Whatever is happening, it isn't injuries."})
    # ---- luck & schedule
    bl.append({"h": "Luck and schedule"})
    lk = m.get("luck") or 0; exp_w = m["w"] - lk
    opp3 = f["o_tp"] - L["o_tp"]; luck_pts = -opp3 * f["o_tpa_g"] * 3
    txt = (f"Based on their point differential, a team like this would usually have about {round(exp_w)} wins; they have {m['w']}. "
           + ("That's close enough that luck in close games isn't a big part of it. " if abs(lk) < 1.5 else f"They've {'won' if lk > 0 else 'lost'} about {round(abs(lk))} more than their margin says they should have, and that usually evens out. "))
    txt += (f"Opponents are shooting {pc(f['o_tp'])} from three against them, {('well above' if opp3 > .015 else 'well below' if opp3 < -.015 else 'right around')} the league's {pc(L['o_tp'])}. "
            + (f"A defense has little say in that: across {LN('nba') or 11} NBA seasons it hardly carried over from the first half to the second (a correlation of {f2(LR('nba', 'o_tp') or .11)}). It's been worth about {n1(abs(luck_pts))} points a game {'against' if luck_pts < 0 else 'for'} them, and most of that should fade. " if abs(opp3) > .015 else ""))
    if "sos" in m:
        rs = 1 + sum(1 for x in D["teams"].values() if x.get("sos", -99) > m["sos"])
        txt += f"Their schedule so far ranks {ordn(rs)} of {len(D['teams'])} in difficulty" + (" (one of the toughest)." if rs <= len(D["teams"]) * .2 else " (one of the easiest)." if rs > len(D["teams"]) * .8 else ".")
    bl.append({"p": txt})
    # ---- the other side
    bl.append({"h": "What's working" if not good else "The holes"})
    oth = []
    if not good:
        k1, v1 = srt[-1]
        if v1 > 1.5: oth.append(f"{FACT_TEXT[k1][0]} is a strength ({sg(v1)} per 100)")
        if len(rot):
            bs = rot[rot.mpg >= 18].sort_values("ts", ascending=False)
            if len(bs) and bs.iloc[0].ts > lgts + .02: oth.append(f"{bs.iloc[0]['name']} has been efficient ({pc(bs.iloc[0].ts)} true shooting, {n1(bs.iloc[0].ppg)} points a game)")
            if "onoff" in rot.columns and rot.onoff.notna().any():
                bo = rot[rot.onoff.notna()].sort_values("onoff").iloc[-1]
                if bo.on > 0: oth.append(f"they actually win the minutes {bo['name']} plays ({sg(bo.on)} per {PER[sport]})")
        if sp["home"][1] > 0: oth.append(f"they're {sg(sp['home'][1])} a game at home")
        if lk <= -1.5: oth.append(f"they've been unlucky: about {round(-lk)} wins below what their margin suggests")
        if luck_pts < -1: oth.append("opponents have shot unusually well from three against them, which should cool off")
        bl.append({"p": ("There's something to build on. " + "; ".join(cap(o) if i == 0 else o for i, o in enumerate(oth)) + ". " if oth else "Honestly, not much. ")
                        + ("" if oth else "They need more than tweaks.")})
    else:
        k1, v1 = srt[0]
        if v1 < -0.5: oth.append(f"{FACT_TEXT[k1][0]} is a real weakness ({sg(v1)} per 100)")
        if len(rot):
            ws = rot[rot.mpg >= 20].sort_values("ts")
            if len(ws) and ws.iloc[0].ts < lgts - .03: oth.append(f"{ws.iloc[0]['name']} has struggled to score efficiently ({pc(ws.iloc[0].ts)} true shooting in {n1(ws.iloc[0].mpg)} minutes)")
        if sp["road"][1] < 0: oth.append(f"they're {sg(sp['road'][1])} a game on the road")
        if len(ce["lost"]) >= 2: oth.append(f"they've let {plural(len(ce['lost']), 'big lead')} get away")
        bl.append({"p": (("There's plenty left to fix: " if mid else "The soft spots: " if len(oth) > 1 else "The soft spot: ") + "; ".join(oth) + "." if oth else "Not much. There's no part of this team that's clearly bad.")})
    if not good:
        bl.append({"h": "What would change things"})
        fixes = []
        k0, v0 = srt[0]
        fixes.append(f"{FIXV[k0]}, the single biggest leak at {sg(v0)} per 100 possessions")
        if blame and any(b_[0] == "player" for b_ in blame):
            fixes.append(f"spread the offense around: {star['name']} is using {n1(star.usg)}% of possessions at below-average efficiency")
        if len(rot) and "onoff" in rot.columns and rot.onoff.notna().any():
            bo = rot[rot.onoff.notna() & (rot.mpg < 26)].sort_values("onoff")
            if len(bo) and bo.iloc[-1].onoff >= 5: fixes.append(f"more minutes for {bo.iloc[-1]['name']}, whose on/off ({sg(bo.iloc[-1].onoff)}) is the best on the team but who plays only {n1(bo.iloc[-1].mpg)} minutes a game")
        if "tov" in keys and k0 != "Turnovers": fixes.append("cut the turnovers")
        if "fouls" in keys and k0 != "Fouling (opp FT rate)": fixes.append("stop sending people to the line")
        if tot_missed >= 15: fixes.append("get healthy")
        bl.append({"p": "In order of impact: " + "; ".join(f"**{i + 1}.** {x}" for i, x in enumerate(fixes[:4])) + "."})
    # ---- verdict
    bl.append({"h": "The verdict" if not good else "So, how real is it?"})
    if not good:
        parts = [(FACT_TEXT[k][0], -v, f"{sg(v)} per 100") for k, v in srt[:3] if v < -1]
        if tot_missed >= 15: parts.append(("injuries", min(tot_missed / 8, 3.5), f"{tot_missed} games lost by regulars"))
        for kd, who, w in blame:
            if kd in ("player", "decline") and w > 1: parts.append((f"{who}'s efficiency", w, "high usage, low efficiency" if kd == "player" else "well below his last full season"))
            if kd == "onoff": parts.append((f"minutes with {who}", min(w, 3), "the worst on/off in the rotation"))
        if luck_pts < -1.5: parts.append(("opponents' hot three-point shooting", -luck_pts, f"{sg(luck_pts)} a game"))
        if lk <= -1.5: parts.append(("close-game luck", -lk, f"about {round(-lk)} wins below their margin"))
        if "leads" in keys or "close" in keys: parts.append(("late-game execution (coaching included)", 2.0, "leads lost, close games"))
        parts.sort(key=lambda r: -r[1]); seen = set(); parts = [p for p in parts if not (p[0] in seen or seen.add(p[0]))]
        if parts:
            bl.append({"p": "Splitting the blame, biggest share first: " + "; ".join(f"**{cap(p[0])}** ({p[2]})" for p in parts[:4]) + "."})
        k0, v0 = srt[0]
        bl.append({"p": f"Start with {FACT_TEXT[k0][0]}. Just getting to league average there is worth {n1(-v0)} points per 100 possessions, roughly "
                        f"{plural(round(-v0 * WINS_PER_PT[sport] * max(0, SEASON_G[sport] - m['gp']) / SEASON_G[sport]), 'win')} over the rest of the season. "
                        + ("Nothing else on the list comes close." if len(srt) > 1 and -v0 > 2 * -srt[1][1] else "The next item is almost as big, though, so one fix won't be enough.")})
    else:
        parts = [(FACT_TEXT[k][0], v, f"{sg(v)} per 100") for k, v in srt[::-1][:3] if v > 1]
        if parts: bl.append({"p": ("What they do best, in order: " if mid else "What's driving it, in order: ") + "; ".join(f"**{cap(p[0])}** ({p[2]})" for p in parts) + "."})
        risks = []
        if lk >= 1.5: risks.append(f"they've won about {round(lk)} more games than their margin suggests")
        if opp3 < -.015: risks.append(f"opponents are shooting just {pc(f['o_tp'])} from three, which is partly luck (worth about {sg(luck_pts)} a game)")
        if srt[0][1] < -1: risks.append(f"{FACT_TEXT[srt[0][0]][0]} is a real weakness ({sg(srt[0][1])} per 100)")
        if tot_missed <= 5: risks.append("they've been unusually healthy, and that rarely lasts all season")
        if sp["good"][1] < 0: risks.append(f"they're {sp['good'][0]} against above-average teams")
        bl.append({"p": ("What could derail it: " + "; ".join(risks) + ". " if risks else "Nothing obvious: the margin backs up the record, and they haven't leaned on luck. ")
                        + ("" if mid else "This looks like it'll last." if len(risks) <= 1 else "A good team, but probably not quite as good as the record." if lk >= 1.5 else "A good team, and if anything a little better than its record." if lk <= -1.5 else "They're good, and those are the questions.")})
        if mid:
            bl.append({"p": f"So which team is this? The season says {'average' if abs(f['net']) < 2 else 'a bit above average' if f['net'] > 0 else 'below average'} ({sg(f['net'])} per 100 possessions). The last ten games say {'very good' if last10['net'] >= 6 else 'good' if last10['net'] >= 3 else 'about the same'} ({sg(last10['net'])}). "
                            f"BFS counts recent games more but doesn't forget the others, and has them {ordn(m['rk'])} of {len(D['teams'])}. " + (f"The record undersells them by about {plural(round(-lk), 'win')}. " if lk <= -1.5 else f"The record flatters them by about {plural(round(lk), 'win')}. " if lk >= 1.5 else "")
                            + "Ten games is enough to notice, not enough to be sure."})
    nx = next_games(D, t, 8)
    if nx:
        avg = float(np.mean([p for _, _, p in nx]))
        bl.append({"h": "What's next"})
        bl.append({"p": next_line(D, t, sport) + (f" Across those {len(nx)} games, BFS has them at {pc(avg, 0)} on average"
                        + (", a stretch that could change the conversation." if (avg > .55 and not good) else ", a real test." if (avg < .45 and good) else ".") if len(nx) >= 3 else "")})
    bl.append(learn_block(sport))
    nm_ = tm.Short if sport != "ncaam" else tm.place
    vb = "is" if sport == "ncaam" and not tm.short.startswith("the ") else "are"
    if not good:
        title = pick(sid + "t", f"What's actually wrong with {tm.short}? A full diagnosis", f"Why {tm.short} {vb} {m['rec']}: offense, defense, players, coaching or luck?",
                     f"Breaking down {tm.short}: who's to blame for {m['rec']}?")
    else:
        title = pick(sid + "t", f"{poss_(tm.Short)} run, taken apart: what's real and what isn't", f"Are {tm.short} actually getting better? Inside a {m['rec']} team: what's real") if mid else pick(sid + "t", f"How {tm.short} got this good, and what could stop them", f"Inside {tm.short} at {m['rec']}: what's real and what isn't",
                     f"Why {tm.short} keep winning: a full breakdown")
    dek = (f"Offense {rk_txt(ro, n_, sport)}, defense {rk_txt(rd, n_, sport)}. The four factors, the players, the coaching evidence, injuries and luck, and a verdict on who's to blame."
           if not good else f"Offense {rk_txt(ro, n_, sport)}, defense {rk_txt(rd, n_, sport)}. What drives it, who drives it, and what could go wrong.")
    return story(sid, sport, "deep", title, dek, bl, team=t, sub="diagnosis")


# ------------------------------------------------------------------------------------------------ 3. hidden
def hidden_facts(sport, D, T, P, per, L):
    """candidate numbers nobody is talking about: (key, |z|, team, player row or None, kind, value, rank, n, payload)"""
    out = []
    TT = T[T.team.isin(per)]
    G = {t: g for t, g in TT.groupby("team")}
    big = B.BIG_LEAD[sport]
    def team_stat(vals, kind, only=None):
        v = np.array(list(vals.values()), dtype=float); mu, sd = v.mean(), v.std()
        if sd <= 0: return
        for t, x in vals.items():
            if t not in D["teams"] or D["teams"][t]["gp"] < 10: continue
            z = (x - mu) / sd
            if only == "hi" and z < 0: continue
            r = 1 + sum(1 for y in v if (y > x if z > 0 else y < x))
            out.append((f"{kind}-{t}", abs(z), t, None, kind, float(x), r, len(v), {"mu": float(mu), "sd": float(sd), "hi": bool(z > 0), "vals": vals}))
    team_stat({t: float(((g.m < 0) & (g.lead >= big)).sum()) for t, g in G.items()}, "blown", "hi")
    team_stat({t: float(((g.m > 0) & (g.o_lead >= big)).sum()) for t, g in G.items()}, "comeback", "hi")
    out[:] = [o for o in out if not (o[4] in ("blown", "comeback") and o[5] < 4)]     # a count of three is not a story
    team_stat({t: per[t]["ptov"] for t in G}, "ptov")
    team_stat({t: per[t]["paint"] for t in G}, "paint")
    team_stat({t: per[t]["o_tp"] - L["o_tp"] for t in G}, "opp3")
    team_stat({t: per[t]["fta_d"] for t in G}, "fta")
    cl = {}
    for t, g in G.items():
        c = g[g.m.abs() <= B.CLOSE[sport]]
        if len(c) >= 6: cl[t] = float((c.m > 0).mean())
    if len(cl) > 5: team_stat(cl, "close")
    bench = {}
    for t, g in G.items():
        pp = P[(P.team == t) & P.played & P.gid.isin(set(g.gid))]
        if len(pp): bench[t] = float(pp[~pp.starter].pts.sum() / max(pp.pts.sum(), 1))
    team_stat(bench, "bench")
    if sport != "ncaam" and P.pm.notna().any():
        rows = []
        for t in G:
            pl = B.players(T, P, t, sport)
            if not len(pl) or "onoff" not in pl.columns: continue
            for r in pl[(pl.mpg >= 22) & (pl.g >= max(8, .5 * len(G[t]))) & (pl.off_min >= 150)].itertuples():
                if not math.isnan(r.onoff): rows.append((t, r))
        if len(rows) > 10:
            v = np.array([r.onoff for _, r in rows]); mu, sd = v.mean(), v.std()
            for t, r in rows:
                z = (r.onoff - mu) / sd
                rk = 1 + sum(1 for y in v if (y > r.onoff if z > 0 else y < r.onoff))
                out.append((f"onoff-{r.pid}", abs(z) * (0.6 if r.usg >= 28 else 1.0), t, r, "onoff", float(r.onoff), rk, len(v), {"mu": float(mu), "sd": float(sd), "hi": bool(z > 0),
                                                                                                    "vals": {f"{tt}:{rr.name}": rr.onoff for tt, rr in rows}}))
    return out


def league_table(D, vals, fmt, hi, n=5, mark=None):
    """the top (or bottom) n of a league-wide number, with the subject's row marked"""
    items = sorted(vals.items(), key=lambda kv: -kv[1] if hi else kv[1])
    rows = []
    for i, (k, v) in enumerate(items[:n]):
        nm = D["teams"][k]["s"] if k in D["teams"] else k.split(":", 1)[-1] + f" ({D['teams'][k.split(':')[0]]['ab']})" if ":" in k else k
        rows.append([str(1 + sum(1 for w in vals.values() if (w > v if hi else w < v))), nm, fmt(v)])      # ties share a rank
    return rows


def hidden_story(sport, D, T, P, per, L, fact, ADV, story, NOW):
    key, z, t, prow, kind, x, rk, N, pay = fact
    tm = Tm(D, t, sport); m = D["teams"][t]; f = per[t]; G = B.games_of(T, t)
    hi = pay["hi"]; mu = pay["mu"]; vals = pay["vals"]
    sid = f"deep-{sport}-hidden-{key}-{NOW.strftime('%Y%m%d')}"
    lg = LEAGUE[sport]; big = B.BIG_LEAD[sport]
    bl = []
    def corr(fn):
        xs, ys = [], []
        for tt, ff in per.items():
            try: v = fn(tt, ff)
            except Exception: v = None
            if v is None or (isinstance(v, float) and math.isnan(v)): continue
            xs.append(v); ys.append(ff["net"])
        return float(np.corrcoef(xs, ys)[0, 1]) if len(xs) > 5 else float("nan")
    cr = float("nan"); fmt = lambda v: n1(v)
    rkw = lambda: ("the most" if rk == 1 else f"the {ordn(rk)}-most")
    if kind in ("blown", "comeback"):
        rows = G[(G.m < 0) & (G.lead >= big)] if kind == "blown" else G[(G.m > 0) & (G.o_lead >= big)]
        k = len(rows); fmt = lambda v: str(int(v))
        bl.append({"p": (f"{tm.Full} have lost {plural(k, 'game')} this season after leading by {big} or more. " if kind == "blown" else
                         f"{tm.Full} have won {plural(k, 'game')} this season after trailing by {big} or more. ") + f"That's {rkw()} in {lg}; the average team has {n1(mu)}."})
        bl.append({"p": pick(sid + "h", "The standings don't show it, but fans of this team could probably name every one of these from memory.", "Here's every one of them.")})
        bl.append(table(["Date", "Opponent", "Biggest lead" if kind == "blown" else "Biggest deficit", "Final"],
                        [[nice_date(r.date), ("vs " if r.home else "at ") + tname(D, r.opp), str(int(r.lead if kind == "blown" else r.o_lead)), f"{'L' if r.m < 0 else 'W'} {int(r.pts)}-{int(r.o_pts)}"]
                         for r in rows.itertuples()]))
        rec_ = (m["w"] + k, m["l"] - k) if kind == "blown" else (m["w"] - k, m["l"] + k)
        bl.append({"h": "What it's cost" if kind == "blown" else "What it's been worth"})
        bl.append({"p": (f"Hold those leads and {tm.short} would be {rec(*rec_)} instead of {m['rec']}. " +
                         ("Nobody holds every lead, of course, so that's the ceiling." if k >= 4 else "Nobody holds every lead, of course.")) if kind == "blown" else
                        (f"Flip those games and they'd be {rec(*rec_)} instead of {m['rec']}. "
                         f"The catch is that you have to fall behind by {big} to need a comeback. Their opponents have built a {big}-point lead in "
                         f"{plural(int((G.o_lead >= big).sum()), 'game')} this season.")})
        bigg = rows.assign(d=rows.lead if kind == "blown" else rows.o_lead).sort_values("d", ascending=False).head(3)
        nar = []
        for r in bigg.itertuples():
            who, p_ = top_scorer(P, t, r.gid); ow, op_ = top_scorer(P, r.opp, r.gid)
            if kind == "blown":
                nar.append(f"On {nice_date(r.date)} {'at home against' if r.home else 'at'} {oname(D, r.opp, sport)}, they led by {int(r.d)} and lost by {int(-r.m)}"
                           + (f"; {ow} scored {op_} for the other side" if ow else "") + ".")
            else:
                nar.append(f"On {nice_date(r.date)} {'at home against' if r.home else 'at'} {oname(D, r.opp, sport)}, they trailed by {int(r.d)} and won by {int(r.m)}"
                           + (f", with {who} scoring {p_}" if who else "") + ".")
        if nar: bl.append({"p": " ".join(nar)})
        fo = B.factors(rows); fr = B.factors(G[~G.gid.isin(set(rows.gid))])
        if fo and fr and len(rows) >= 3:
            po, pr = B.points(fo, L), B.points(fr, L)
            d_ = sorted(((kk, po[kk] - pr[kk]) for kk in po), key=lambda r: r[1])
            kk, v = d_[0] if kind == "blown" else d_[-1]
            bl.append({"h": "What happens in those games"})
            if kind == "blown":
                bl.append({"p": f"A box score can't show the moment a lead went, only what was different about those nights as a whole. Compared with the rest of their season, "
                                f"the biggest gap is in {FACT_TEXT[kk][0]}: {sg(v)} points per 100 possessions worse. " + mechanism(kk, fr, fo, 'in their other games', 'in those games') + " "
                                + {"Turnovers": "Those are the possessions that turn into a layup at the other end.",
                                   "Shot defense (opp eFG%)": "In other words, the other team got hot.",
                                   "Shooting (eFG%)": "In other words, they went cold.",
                                   "Fouling (opp FT rate)": "Fouling hands the other team free points and stops the clock, the two things a trailing team wants most."}.get(kk, "")})
            else:
                bl.append({"p": f"What powers the comebacks? Compared with the rest of their season, the biggest difference in those games is {FACT_TEXT[kk][0]}, {sg(v)} points per 100 possessions better. "
                                + mechanism(kk, fr, fo, 'in their other games', 'in the comebacks') + " Some of that is built in: these are all games they won, and you'd expect the numbers to look good in wins."})
        cr = corr(lambda tt, ff: float(((T[T.team == tt].m < 0) & (T[T.team == tt].lead >= big)).sum()) if kind == "blown" else float(((T[T.team == tt].m > 0) & (T[T.team == tt].o_lead >= big)).sum()))
        # who scores in those games
        pp = P[(P.team == t) & P.played]
        a_ = pp[pp.gid.isin(set(rows.gid))].groupby("name").agg(pts=("pts", "mean"), g=("gid", "nunique"))
        b_ = pp[~pp.gid.isin(set(rows.gid))].groupby("name").agg(pts=("pts", "mean"))
        j = a_.join(b_, rsuffix="_o").dropna(); j = j[j.g >= max(2, len(rows) // 2)]
        if len(j):
            j["d"] = j.pts - j.pts_o
            hero = j.sort_values("d", ascending=(kind == "blown")).iloc[0]; nmh = j.sort_values("d", ascending=(kind == "blown")).index[0]
            bl.append({"p": (f"The player whose scoring changes most in those games is {nmh}: {n1(hero.pts)} points a game, against {n1(hero.pts_o)} in their other games."
                             + (f" That's over only {plural(int(hero.g), 'game')}, so don't pin it on him." if kind == "blown" else ""))})
    elif kind == "ptov":
        fmt = lambda v: sg(v)
        bl.append({"p": f"{tm.Full} are {sg(x)} points a game off turnovers against their opponents. That margin is {rk_txt(rk if hi else N + 1 - rk, N, sport)}."})
        bl.append({"p": "A steal at half court is worth more than the possession it ends, because the shot at the other end is often a layup against nobody. "
                        "Win or lose that trade by a few points every night and you're starting each game a basket ahead or behind."})
        bl.append({"stats": [["Their turnover rate", pc(f["tov"]), rk_txt(*B.rank(per, t, "tov", False), sport)], ["Opponents' turnover rate", pc(f["o_tov"]), rk_txt(*B.rank(per, t, "o_tov"), sport)],
                             ["Fast-break margin", sg(f["fb"]), "points a game"]]})
        tr = B.rank(per, t, "tov", False)[0]; orr = B.rank(per, t, "o_tov")[0]
        bl.append({"h": "Where it comes from"})
        bl.append({"p": "There are two halves to this number: how often you give the ball away, and how often you take it. "
                        + (f"For {tm.short}, it's mostly {'their own ball security' if abs(tr - N / 2) > abs(orr - N / 2) else 'how often their defense takes the ball away'}: "
                           f"they rank {ordn(tr)} of {N} in avoiding turnovers and {ordn(orr)} of {N} in forcing them.")})
        pl = B.players(T, P, t, sport)
        if len(pl):
            stl = pl[pl.mpg >= 12].sort_values("spg", ascending=False).head(2); tov = pl[pl.mpg >= 15].sort_values("tpg", ascending=False)
            bl.append({"h": "Who's behind it"})
            bl.append({"p": "The ball hawks: " + "; ".join(f"{r['name']} ({n1(r.spg)} steals a game)" for _, r in stl.iterrows()) + ". "
                            + (f"On the other side, {tov.iloc[0]['name']} turns it over {n1(tov.iloc[0].tpg)} times a game, the most on the team, on {n1(tov.iloc[0].usg)}% usage"
                               + (" (that comes with having the ball so much)." if tov.iloc[0].usg >= 25 else ".") if len(tov) else "")})
        cr = corr(lambda tt, ff: ff["ptov"])
    elif kind == "paint":
        fmt = lambda v: sg(v)
        bl.append({"p": f"{tm.Full} are {sg(x)} points a game in the paint against their opponents. That margin is {rk_txt(rk if hi else N + 1 - rk, N, sport)}."})
        bl.append({"p": "Shots at the rim go in more often than anything else, and they draw fouls. A team that wins the paint by a lot is "
                        "bigger, better at getting to the basket, or better at protecting its own. One that loses it badly has a problem at one end or the other, so it's worth finding out which."})
        bl.append({"stats": [["Their twos", pc(f["two"]), rk_txt(*B.rank(per, t, "two"), sport)], ["Opponents' twos", pc(f["o_two"]), rk_txt(*B.rank(per, t, "o_two", False), sport)],
                             ["Three-point rate", pc(f["tpar"]), "of their shots"]]})
        bl.append({"h": "Style or substance?"})
        bl.append({"p": f"Some of this is a choice. {tm.Short} take {pc(f['tpar'])} of their shots from three (league: {pc(L['tpar'])}) and opponents take {pc(f['o_tpar'])} against them. "
                        + ("A team that lives behind the arc will naturally score less inside; what matters is whether the threes make up for it. " if f["tpar"] > L["tpar"] + .03 and not hi else
                           "They're getting inside by design, and it's working. " if hi and f["tpar"] < L["tpar"] else "")
                        + f"Their overall shooting (eFG%) is {pc(f['efg'])}, {rk_txt(*B.rank(per, t, 'efg'), sport)}."})
        bl.append({"p": f"Broken in two: they score {n1(f['paint_f'])} points a game in the paint ({rk_txt(*B.rank(per, t, 'paint_f'), sport)}) and allow {n1(f['paint_a'])} "
                        f"({rk_txt(*B.rank(per, t, 'paint_a', False), sport)}). They block {n1(f['blk_g'])} shots a game ({rk_txt(*B.rank(per, t, 'blk_g'), sport)}) and get {n1(f['o_blk_g'])} of theirs blocked."
                        + (" So the edge is mostly at the defensive end: the rim is protected." if B.rank(per, t, 'paint_a', False)[0] < B.rank(per, t, 'paint_f')[0] and hi else
                           " So the edge is mostly at the offensive end: they get to the rim." if hi else
                           " So the problem is mostly at the defensive end: opponents get to the rim." if B.rank(per, t, 'paint_a', False)[0] > B.rank(per, t, 'paint_f')[0] else
                           " So the problem is mostly at the offensive end: they can't score inside.")})
        pl = B.players(T, P, t, sport)
        if len(pl):
            r = pl[pl.mpg >= 15].sort_values("rpg", ascending=False).head(2)
            bl.append({"p": "Around the rim, the key names: " + "; ".join(f"{q['name']} ({n1(q.rpg)} rebounds and {n1(q.bpg)} blocks a game)" for _, q in r.iterrows()) + "."})
        cr = corr(lambda tt, ff: ff["paint"])
    elif kind == "opp3":
        fmt = lambda v: sg(100 * v) + " pts"
        bl.append({"p": f"Opponents are shooting {pc(f['o_tp'])} from three against {tm.full}. The league average is {pc(L['o_tp'])}. That gap of {sg(100 * x)} percentage points is "
                        f"{'the biggest' if rk == 1 else 'the ' + ordn(rk) + '-biggest'} in {lg} in that direction."})
        bl.append({"p": "A defense decides how many threes you take and, to a degree, how open they are. Whether they go in is mostly up to the shooter. "
                        + (f"The numbers back that up: over {LN('nba')} NBA seasons, how well a team's opponents shot threes in the first half said almost nothing about the second half (a correlation of {f2(LR('nba', 'o_tp'))}), while how many they took carried over well ({f2(LR('nbax', 'o_tpar'))}). " if LR('nba', 'o_tp') is not None and LR('nbax', 'o_tpar') is not None else "")
                        + f"So most of this is {'good' if x < 0 else 'bad'} luck, and it shouldn't last."})
        luck_pts = -x * f["o_tpa_g"] * 3
        bl.append({"stats": [["Opp. 3P%", pc(f["o_tp"]), f"league {pc(L['o_tp'])}"], ["Opp. threes a game", n1(f["o_tpa_g"]), f"league {n1(L['o_tpa_g'])}"],
                             ["Worth", f"{sg(luck_pts)} pts", "a game, against league average"]]})
        bl.append({"h": "What it's worth"})
        bl.append({"p": f"Multiply it out: on {n1(f['o_tpa_g'])} opponent threes a game, that gap is worth about {sg(luck_pts)} points a game to {tm.short}. Their actual margin is {sg(m['mov'])}. "
                        f"With league-average three-point luck they'd be around {sg(m['mov'] - luck_pts)}, "
                        + ("which is a different team." if abs(luck_pts) > 2 else "a small but real difference.")})
        bl.append({"h": "The part they do control"})
        bl.append({"p": f"They allow {n1(f['o_tpa_g'])} three-point attempts a game, {pc(f['o_tpar'])} of opponents' shots (league: {pc(L['o_tpar'])}). "
                        + ("That's fewer than most teams, and that part is a skill." if f["o_tpar"] < L["tpar"] - .02 else
                           "That's more than most teams, so the low percentage is hiding a lot of shots." if f["o_tpar"] > L["tpar"] + .02 and x < 0 else
                           "That's more than most teams, so they're giving up the shot as well as getting unlucky on it." if f["o_tpar"] > L["tpar"] + .02 else "That's about average.")
                        + f" Inside the arc, where defense matters more, opponents shoot {pc(f['o_two'])} against them ({rk_txt(*B.rank(per, t, 'o_two', False), sport)}), which is the truer read on this defense."})
        cr = corr(lambda tt, ff: ff["o_tp"])
    elif kind == "fta":
        fmt = lambda v: sg(v)
        bl.append({"p": f"{tm.Full} attempt {sg(x)} free throws a game more than their opponents, {'the biggest gap' if rk == 1 else 'the ' + ordn(rk) + '-biggest gap'} in {lg} in that direction."})
        bl.append({"p": "Fans like to blame the officials for a gap like this. It carries over from one half of a season to the next far too well for that "
                        + (f"(a correlation of {f2(LR('nbax', 'fta_d'))} over {LN('nbax')} NBA seasons), " if LR('nbax', 'fta_d') is not None else "") + "so it's mostly about how teams play: who attacks the rim, and who defends without reaching."})
        bl.append({"stats": [["Their free throws", f"{n1(f['ftm_g'])} of {n1(f['fta_g'])}", f"a game, {pc(f['ftp'])}"], ["Opponents'", f"{n1(f['o_ftm_g'])} of {n1(f['o_fta_g'])}", f"a game, {pc(f['o_ftp'])}"],
                             ["Fouls", f"{n1(f['pf_g'])} committed", f"{n1(f['o_pf_g'])} drawn a game"]]})
        bl.append({"h": "Where the gap comes from"})
        own = f["fta_g"] - L["fta_g"]; opp_ = L["o_fta_g"] - f["o_fta_g"]
        bl.append({"p": f"Split it in two. On offense, they attempt {n1(f['fta_g'])} free throws a game against a league average of {n1(L['fta_g'])} ({sg(own)}). On defense, they allow "
                        f"{n1(f['o_fta_g'])} against an average of {n1(L['o_fta_g'])} ({sg(opp_)} in their favor). "
                        + (f"So it's mostly {'their own attacking' if abs(own) > abs(opp_) else 'their defense'}: "
                           + ("they get to the line more than almost anyone." if abs(own) > abs(opp_) and own > 0 else
                              "they rarely get to the line." if abs(own) > abs(opp_) else
                              "they defend without fouling, which is a skill (staying in front, contesting without reaching)." if opp_ > 0 else
                              "they foul too much, which usually means defenders are getting beaten and reaching."))})
        pts_ = f["ftm_g"] - f["o_ftm_g"]
        bl.append({"p": f"In points, the line is worth {sg(pts_)} a game to them. They make {pc(f['ftp'])} of their free throws and opponents make {pc(f['o_ftp'])}"
                        + (", so they also convert better when they get there." if f["ftp"] > f["o_ftp"] + .03 else ", so the opponents are cashing in at a better rate." if f["ftp"] < f["o_ftp"] - .03 else ".")
                        + f" Over their {m['gp']} games, that's about {abs(round(pts_ * m['gp']))} points {'gained' if pts_ > 0 else 'lost'} at the line."})
        pl = B.players(T, P, t, sport)
        if len(pl):
            pp = P[(P.team == t) & P.played].groupby("name").agg(fta=("fta", "mean"), g=("gid", "nunique"))
            pp = pp[pp.g >= 5].sort_values("fta", ascending=not hi).head(2)
            bl.append({"p": ("Who gets them there: " if hi else "The team's leaders in free-throw attempts are only at ") + "; ".join(f"{i} ({n1(r.fta)} attempts a game)" for i, r in pp.iterrows()) + "."})
        cr = corr(lambda tt, ff: ff["fta_d"])
    elif kind == "close":
        fmt = lambda v: pc(v, 0)
        c = G[G.m.abs() <= B.CLOSE[sport]]; cw = int((c.m > 0).sum()); o_ = G[G.m.abs() > B.CLOSE[sport]]
        bl.append({"p": f"{tm.Full} are {rec(cw, len(c) - cw)} in games decided by {B.CLOSE[sport]} points or fewer. In everything else they're {rec((o_.m > 0).sum(), (o_.m < 0).sum())}."})
        bl.append({"p": "Fans call it clutch. "
                        + (f"If it were, it would keep happening, and it doesn't: over {LN('nbax')} NBA seasons, a team's record in close games in the first half told you nothing about its record in the second (a correlation of {f2(LR('nbax', 'close'))})." if LR('nbax', 'close') is not None else "It's mostly luck.")})
        bl.append(game_log(D, c, sport))
        lk = m.get("luck") or 0
        bl.append({"p": f"Their point differential is {sg(m['mov'])} a game, which on its own suggests about {round(m['w'] - lk)} wins. They have {m['w']}. "
                        + ("The close games are where that gap comes from." if abs(lk) >= 1.5 else "So the close games haven't moved the record much yet.")})
        fo = B.factors(c); fr = B.factors(o_)
        if fo and fr and len(c) >= 5:
            po, pr = B.points(fo, L), B.points(fr, L)
            d_ = sorted(((kk, po[kk] - pr[kk]) for kk in po), key=lambda r: r[1])
            kk, v = (d_[-1] if hi else d_[0])
            bl.append({"h": "What decides their close games"})
            bl.append({"p": f"Compared with their other games, the biggest difference in the close ones is {FACT_TEXT[kk][0]}, {sg(v)} points per 100 possessions. "
                            + mechanism(kk, fr, fo, "in other games", "in close games")
                            + (" Some of that is just late-game fouling." if kk in ("Free throws", "Fouling (opp FT rate)") else "")})
        pp = P[(P.team == t) & P.played]
        a_ = pp[pp.gid.isin(set(c.gid))].groupby("name").agg(pts=("pts", "mean"), g=("gid", "nunique"), ftm=("ftm", "sum"), fta=("fta", "sum"))
        b_ = pp[~pp.gid.isin(set(c.gid))].groupby("name").agg(pts_o=("pts", "mean"))
        j = a_.join(b_).dropna(); j = j[j.g >= max(3, len(c) // 2)].sort_values("pts", ascending=False)
        if len(j):
            r0 = j.iloc[0]; nm0 = j.index[0]
            bl.append({"p": f"Their go-to scorer in those games is {nm0}: {n1(r0.pts)} points a game in the close ones, against {n1(r0.pts_o)} in the rest"
                            + (f", and {int(r0.ftm)} of {int(r0.fta)} from the line." if r0.fta >= 8 else ".")})
    elif kind == "bench":
        fmt = lambda v: pc(v, 0)
        pp = P[(P.team == t) & P.played]
        bench = pp[~pp.starter].groupby("name").agg(pts=("pts", "sum"), g=("gid", "nunique"), mn=("min", "sum")).sort_values("pts", ascending=False)
        bl.append({"p": f"{pc(x, 0)} of {poss_(tm.short)} points come from players who didn't start the game, {'the most' if hi and rk == 1 else 'the fewest' if rk == 1 else 'the ' + ordn(rk) + ('-most' if hi else '-fewest')} in {lg} "
                        f"(average: {pc(mu, 0)})."})
        bl.append({"p": ("That can mean a deep team. It can also mean starters who aren't producing. The plus-minus below helps tell which." if hi else
                         "That's a lot to ask of the starters over a full season.")})
        if len(bench):
            bl.append(table(["Bench player", "Games", "Points a game", "Minutes a game"], [[i, int(r.g), n1(r.pts / r.g), n1(r.mn / r.g)] for i, r in bench.head(5).iterrows()]))
        bp_ = pp[~pp.starter].groupby("gid").pts.sum().mean()
        lgb = P[P.played & ~P.starter & P.team.isin(per)].groupby(["gid", "team"]).pts.sum().mean()
        bl.append({"p": f"In raw terms, their bench scores {n1(bp_)} points a game; the league's average bench scores {n1(lgb)}."})
        if pp.pm.notna().any():
            bm = pp[~pp.starter]; sm = pp[pp.starter]
            b48 = PER[sport] * bm.pm.sum() / max(bm["min"].sum(), 1); s48 = PER[sport] * sm.pm.sum() / max(sm["min"].sum(), 1)
            bl.append({"p": f"Are those good minutes? By plus-minus, the bench players have been {sg(b48)} per {PER[sport]} minutes on the floor, and the starters {sg(s48)}. "
                            + ("So the bench wins its minutes, too." if b48 > 0 and b48 >= s48 - 2 else
                               "The bench scores, but it gives some of it back at the other end." if b48 < 0 and hi else
                               "The starters are carrying them." if s48 > b48 else "")})
        st = pp[pp.starter].groupby("gid")["min"].sum().mean()
        bl.append({"p": f"Their starters play {n1(st)} minutes a game between them, out of about {5 * PER[sport]}." + (" That's a heavy load to carry into the second half of the season." if st >= 5 * PER[sport] * .78 else "")})
    elif kind == "onoff":
        r = prow; fmt = lambda v: sg(v)
        bl.append({"p": f"With **{r.name}** on the floor, {tm.full} are {sg(r.on)} per {PER[sport]} minutes. With him on the bench, {sg(r.off)}. That on/off gap of {sg(r.onoff)} is "
                        f"{'the biggest' if rk == 1 else 'the ' + ordn(rk) + '-biggest'} {'positive' if hi else 'negative'} split among the {N} regulars BFS tracks in {lg}."})
        bl.append({"p": ("That doesn't make him the best player in the league. On/off measures the lineups he's in, not him, and a bad backup makes anyone look good. "
                         "So the question is how much of this is his."
                         if hi else
                         "Don't read that as his grade. On/off measures the lineups he's in, and a player who always faces starters, or whose backup is having a great season, can post an ugly number without playing badly. "
                         "So the question is how much of this is his.")})
        bl.append({"stats": [["Minutes", n1(r.mpg), "a game"], ["Points", n1(r.ppg), f"{pc(r.ts)} TS"], ["Usage", f"{n1(r.usg)}%", ""], ["On / off", f"{sg(r.on)} / {sg(r.off)}", f"per {PER[sport]}"]]})
        if ADV:
            q = (ADV.get("players") or {}).get(r.pid)
            if q and (q.get("s") or {}).get("bpm") and q["s"]["bpm"][1] is not None:
                bpm, bp = q["s"]["bpm"]; ob = (q["s"].get("obpm") or [0])[0]; db = (q["s"].get("dbpm") or [0])[0]
                side_ = 1 if bpm > 1.5 else -1 if bpm < -1 else 0; agree = side_ == (1 if hi else -1)
                bl.append({"p": f"{'The box-score estimate agrees' if agree else 'The box score has him close to average' if not side_ else 'The box-score estimate disagrees'}: his Box Plus/Minus is {sg(bpm)} (better than {min(99, round(bp))}% of qualified players), {sg(ob)} on offense and {sg(db)} on defense. "
                                + ("Two different methods, same answer, which makes it easier to believe." if agree else "So the lineups around him are probably a big part of the on/off number.")})
        mine = P[(P.pid == r.pid) & P.played & (P.team == t)].merge(G[["gid", "m"]], on="gid")
        if len(mine) >= 6:
            neg = int((mine.pm < 0).sum()); w_ = mine[mine.m > 0].pm.mean(); l_ = mine[mine.m < 0].pm.mean() if (mine.m < 0).any() else float("nan")
            bl.append({"p": f"Game by game: he's finished with a negative plus-minus in {plural(neg, 'game')} of {len(mine)}. He averages {sg(w_)} in wins"
                            + (f" and {sg(l_)} in losses." if not math.isnan(l_) else ", and they haven't lost with him yet.")
                            + (f" His best night was {sg(mine.pm.max(), 0)}, his worst {sg(mine.pm.min(), 0)}." )})
            missed = G[~G.gid.isin(set(mine.gid))]
            if len(missed) >= 2:
                fm = B.factors(missed); fp_ = B.factors(G[G.gid.isin(set(mine.gid))])
                bl.append({"p": f"And in the {plural(len(missed), 'game')} he missed, {tm.short} went {rec(fm['w'], fm['l'])} with a {sg(fm['net'])} net rating, against {sg(fp_['net'])} in the games he played."})
        tp = B.players(T, P, t, sport)
        bk = tp[(tp.pid != r.pid) & (tp.mpg >= 15)].sort_values("onoff", ascending=not hi).head(1) if "onoff" in tp.columns else tp.head(0)
        if len(bk):
            q = bk.iloc[0]
            bl.append({"p": f"For context on the roster: the next-{'best' if hi else 'worst'} on/off among {poss_(tm.short)} regulars is {q['name']} at {sg(q.onoff)}."})
    else:
        return None
    bl.append({"p": team_context(D, t, f, per, L, sport, tm)})
    # ---- how it compares
    bl.append({"h": "How it compares"})
    if kind != "onoff":
        tb_ = league_table(D, vals, fmt, hi)
        if not any(D["teams"][t]["s"] == r_[1] for r_ in tb_): tb_.append([str(rk), D["teams"][t]["s"], fmt(x)])
        bl.append(table(["Rank", "Team", "Value"], tb_))
    else:
        bl.append(table(["Rank", "Player", "On/off per " + str(PER[sport])], league_table(D, vals, fmt, hi)))
    sd = pay["sd"]
    bl.append({"p": (f"One team's plus is another's minus, so the average is zero" if kind in ("ptov", "paint", "fta") else "Measured this way, the league average is zero" if kind == "opp3" else f"The league average is {n1(mu) if kind in ('blown', 'comeback') else fmt(mu)}") + f", and most {'regulars' if kind == 'onoff' else 'teams'} sit within {n1(100 * sd) + ' percentage points' if kind in ('opp3', 'close', 'bench') else n1(sd)} of it. {tm.Short if kind != 'onoff' else prow.name} {'are' if kind != 'onoff' else 'is'} "
                    f"{n1(z)} standard deviations from the middle" + (", the furthest out of anyone in the league." if rk == 1 else f", {ordn(rk)} furthest in that direction.")})
    # ---- does it matter / will it last / good and bad
    bl.append({"h": "Does it actually matter for winning?"})
    if not math.isnan(cr):
        strength = "strongly" if abs(cr) >= .6 else "moderately" if abs(cr) >= .35 else "only weakly"
        bl.append({"p": f"Across {lg} this season, this number is {strength} tied to winning: its correlation with net rating is {n1(cr, 2)} "
                        f"(1 would mean it moves perfectly with net rating, 0 not at all). "
                        + ("So this does tend to separate good teams from bad ones." if abs(cr) >= .5 else
                           "So it's connected, but plenty of teams win or lose for other reasons." if abs(cr) >= .25 else
                           "So around the league, it doesn't separate good teams from bad ones.")})
    else:
        bl.append({"p": f"On its own, a number like this doesn't decide games. What it does is change how you read the team: {tm.short} are {m['rec']} with a {sg(f['net'])} net rating, "
                        f"{ordn(m['rk'])} in BFS Power, and this is a real part of how they got there."})
    bl.append({"h": "Will it last?"})
    fz = lambda v: fmt(0.0 if abs(v) < 1e-9 else v)
    lt = {"blown": lambda: carried("blown", "how often a team loses after a big lead", sport) + " They'll blow another one, because everybody does. There's just no reason to expect them to keep leading the league in it.",
          "comeback": lambda: carried("comeback", "how often a team wins after a big deficit", sport) + " They'll do it again at some point. There's just no reason to expect it this often.",
          "ptov": lambda: carried("ptov", "points off turnovers", sport, x, mu, fz, m["gp"]),
          "paint": lambda: carried("paint", "the paint margin", sport, x, mu, fz, m["gp"]),
          "opp3": lambda: carried("o_tp", "opponents' three-point percentage", sport, f["o_tp"], L["o_tp"], pc, m["gp"]),
          "fta": lambda: carried("fta_d", "the free-throw gap", sport, x, mu, fz, m["gp"]),
          "close": lambda: carried("close", "a record in close games", sport) + " The better guide is the point differential.",
          "bench": lambda: carried("bench", "the bench's share of the scoring", sport, x, mu, fmt, m["gp"]),
          "onoff": lambda: carried("onoff", "on/off", sport, who="regular player")}[kind]()
    bl.append({"p": lt.strip() or "It's hard to say: nobody has measured this one well."})
    up = (hi and kind not in ("blown",)) if kind != "opp3" else x < 0
    gtxt = {"blown": ("you can't lose a big lead without building one, and they build plenty", "those losses are in the standings for good, whatever caused them"),
            "comeback": ("they've banked wins that looked lost", "they keep falling behind, and most teams that do that lose"),
            "ptov": ("it's worth points every night, and it tends to stick", "it tends to stick, so it probably won't fix itself"),
            "paint": ("easy baskets are going their way", "easy baskets are going the other way"),
            "opp3": ("the wins count, however they came", "they've lost points to shooting they can't control"),
            "fta": ("free points add up", "their opponents keep getting free points, and that isn't bad luck"),
            "close": ("they've banked wins that their margin didn't guarantee", "their record is worse than their play"),
            "bench": ("they can rest starters without falling apart on offense", "the starters are carrying a heavy load"),
            "onoff": ("whatever they're doing in his minutes is working", "those minutes aren't working, whether it's him or the lineups around him")}[kind]
    if kind in ("blown", "comeback"): g_, b_ = gtxt
    elif kind == "opp3": g_, b_ = (gtxt[0], "most of it won't last, so expect their margin to slip") if x < 0 else ("better days are likely ahead", gtxt[1])
    elif kind == "close": g_, b_ = (gtxt[0], "there's no reason to expect it to keep happening") if hi else ("better luck is likely ahead", gtxt[1])
    else: g_, b_ = (gtxt[0], "an injury could take it away") if up else ("getting back to average would be worth real points", gtxt[1])
    bl.append({"h": "The good and the bad"})
    bl.append({"p": f"**The good:** {g_}."})
    bl.append({"p": f"**The bad:** {b_}."})
    watch = {"blown": f"Watch the turnovers and the fouls when they're ahead. Their turnover rate is {pc(f['tov'])}; the league's is {pc(L['tov'])}.",
             "comeback": f"Watch the first quarter. They've fallen behind by {big} or more in {plural(int((G.o_lead >= big).sum()), 'game')}.",
             "ptov": f"Watch the steals and the live-ball turnovers. Their margin is {sg(x)} a game.",
             "paint": f"Watch the size matchups. Their twos go in at {pc(f['two'])} and opponents' at {pc(f['o_two'])}.",
             "opp3": f"Watch opponents' three-point percentage over the next few weeks. It's {pc(f['o_tp'])} now; the league average is {pc(L['o_tp'])}, and that's where it's likely headed.",
             "fta": f"Watch the foul counts. They commit {n1(f['pf_g'])} fouls a game and draw {n1(f['o_pf_g'])}.",
             "close": "Watch the next few close finishes, and expect them to look more like coin flips.",
             "bench": "Watch the minutes. One injury to a starter or a rotation change can flip a bench share overnight.",
             "onoff": f"Watch the lineups that play without him. If those minutes keep going the way they have ({sg(prow.off) if prow is not None else ''} per {PER[sport]}), the split will hold." if prow is not None else ""}[kind]
    if watch:
        bl.append({"h": "What to watch"}); bl.append({"p": watch})
    nl_ = next_line(D, t, sport)
    if nl_: bl.append({"p": nl_})
    bl.append(learn_block(sport))
    nm_ = tm.Full if sport == "ncaam" else tm.Short
    T_ = {"blown": [f"{nm_} keep blowing big leads, and it's costing them", f"Every big lead {tm.short} have lost this season"],
          "comeback": [f"{nm_} keep coming back from big deficits, and that's not entirely a compliment", f"Every big comeback {tm.short} have made this season, and whether it means anything"],
          "ptov": [f"{nm_} and the points that come off turnovers", f"{nm_} {'win' if hi else 'lose'} the turnover battle. Here's what it's worth"],
          "paint": [f"{nm_} {'own' if hi else 'are losing'} the paint. Style, or something more?", f"Inside the numbers: {tm.short} in the paint"],
          "opp3": [f"{nm_} have been {'lucky' if x < 0 else 'unlucky'} on opponents' threes. Here's what it's worth", f"The three-point {'luck' if x < 0 else 'misfortune'} {tm.short} can't control"],
          "fta": [f"{nm_} and the free-throw gap", f"The free-throw line is where {tm.short} {'win' if hi else 'lose'} games"],
          "close": [f"{nm_} in close games: skill, luck or something else?", f"Why {tm.short} keep {'winning' if hi else 'losing'} the close ones"],
          "bench": [f"{nm_} get {'a lot' if hi else 'very little'} from their bench. Does it matter?", f"How much {tm.short} lean on their {'bench' if hi else 'starters'}, and why it matters"],
          "onoff": [f"{nm_} are {n1(abs(prow.onoff)) if prow is not None else ''} points {'better' if hi else 'worse'} with {prow.name if prow is not None else ''} on the floor. How much of that is him?", f"{prow.name if prow is not None else ''} and one of the most extreme on/off splits in {lg}"]}[kind]
    title = pick(sid + "t", *T_)
    dek = {"blown": f"{plural(int(x), 'loss', 'losses')} after leading by {big}+. What happens in those games, what it's cost, and whether it lasts.",
           "comeback": f"{plural(int(x), 'win')} after trailing by {big}+. Resilience, or a warning sign?",
           "ptov": f"{sg(x)} points a game off turnovers. Why it matters, who drives it, and whether it lasts.",
           "paint": f"{sg(x)} points a game in the paint. Style, substance, and what it says about this team.",
           "opp3": f"Opponents are shooting {pc(f['o_tp'])} from three. Why that's mostly out of their hands, and what it's worth.",
           "fta": f"{sg(x)} free-throw attempts a game against opponents. Where the gap comes from, and whether it lasts.",
           "close": "What their record in tight games really says, and what history says happens next.",
           "bench": f"{pc(x, 0)} of their points from the bench. What it means for this team.",
           "onoff": f"{sg(x)} per {PER[sport]} minutes. What on/off can and can't tell you, and what it says here."}[kind]
    s = story(sid, sport, "deep", title, dek, bl, team=t, sub="hidden", fact=key,
              **({"player": {"id": prow.pid, "n": prow.name, "hs": hs(sport, prow.pid)}} if prow is not None else {}))
    s["score"] = z
    return s



# ------------------------------------------------------------------------------------------------ 4. a unit: the offense or the defense
OFF_K = ["Shooting (eFG%)", "Turnovers", "Offensive rebounds", "Free throws"]
DEF_K = ["Shot defense (opp eFG%)", "Forcing turnovers", "Defensive rebounds", "Fouling (opp FT rate)"]


def unit_story(sport, D, T, P, per, L, t, side, best, ADV, story, NOW):
    """how a team built the best (or worst) offense or defense: the four factors on that end, the shot profile, the players, the
    trend, the competition, what is skill and what is luck, and what it means for the season"""
    tm = Tm(D, t, sport); m = D["teams"][t]; f = per[t]; G = B.games_of(T, t); N = len(per)
    off = side == "offense"; key = "ortg" if off else "drtg"
    r, n_ = B.rank(per, t, key, high=off)
    sid = f"deep-{sport}-unit-{side}-{t}-{NOW.strftime('%Y%m%d')}"
    val = f[key]; lg = L[key]; gap = (val - lg) if off else (lg - val)
    vals = sorted((p[key] for p in per.values()), reverse=off)
    nxt = vals[1] if r == 1 else vals[0]
    l10 = B.factors(G.tail(10))
    bl = []
    word = "offense" if off else "defense"
    if best:
        lede = (f"{tm.Full} {'score' if off else 'allow'} {n1(val)} points per 100 possessions, {rk_txt(r, n_, sport)}"
                + (f", {n1(abs(val - nxt))} points better than anyone else" if r == 1 else "") + f". The league average is {n1(lg)}.")
    else:
        lede = (f"{tm.Full} {'score' if off else 'allow'} {n1(val)} points per 100 possessions, {rk_txt(r, n_, sport)}. The league average is {n1(lg)}, "
                f"so they're {'falling' if off else 'giving up'} {n1(abs(gap))} points {'short' if off else 'extra'} every 100 possessions on this end alone.")
    bl.append({"p": lede})
    bl.append({"p": pick(sid + "h",
                         *[(f"Most of it comes from {FACT_TEXT[k_][0]}. {t_}") for k_ in [(max if best else min)(OFF_K if off else DEF_K, key=lambda q_: B.points(f, L)[q_])]
                           for t_ in (("Here's how, who's behind it, and how much of it should last." if best else "Here's what that looks like, who's involved, and whether it can be fixed."),
                                      ("The other three factors matter less, but they're here too." if best else "It's not the whole problem, so the rest is here too."))])})
    bl.append({"stats": [[("Offense" if off else "Defense") + " rating", n1(val), rk_txt(r, n_, sport)], ["League average", n1(lg), "points per 100"],
                         ["Last 10 games", n1(l10[key]), "points per 100"], ["Pace", n1(f["pace"]), "possessions a game"]]})
    pts = B.points(f, L); ks = OFF_K if off else DEF_K
    bl.append({"h": "How they do it" if best else "Where it breaks down"})
    bl.append({"chart": {"type": "cbar", "title": f"{tm.place}: the four factors of the {word}, points per 100 possessions vs the league", "d": 1,
                         "rows": [{"k": k, "v": fl(pts[k])} for k in ks], "note": "Positive helps the team, negative hurts it, against an average team."}})
    srt = sorted(((k, pts[k]) for k in ks), key=lambda r_: -r_[1] if best else r_[1])
    for k, v in srt[:2]:
        bl.append({"p": f"**{cap(FACT_TEXT[k][0])}** ({sg(v)} per 100): {FACT_TEXT[k][2] if v > 0 else FACT_TEXT[k][1]}. {factor_line(k, f, per, t, sport)}."})
    k3, v3 = srt[-1]
    bl.append({"p": (f"The one part that doesn't help: {FACT_TEXT[k3][0]} ({sg(v3)} per 100). " if best and v3 < 0 else
                     f"The one part that works: {FACT_TEXT[k3][0]} ({sg(v3)} per 100). " if not best and v3 > 0 else "")
                    + f"Add the four together and you get {sg(sum(pts[k] for k in ks))} points per 100 possessions, " + (f"right in line with the {sg(gap)} gap to the league average." if abs(sum(pts[k] for k in ks) - gap) < .75 else f"against a real gap of {sg(gap)} to the league average. The rest is things the four factors don't capture, like late-game fouling and heaves.")})
    bl.append({"h": "The shot profile"})
    if off:
        bl.append({"p": f"{pc(f['tpar'])} of their shots are threes (league {pc(L['tpar'])}), and they make {pc(f['tp'])} of them (league {pc(L['tp'])}). Inside the arc they shoot {pc(f['two'])} "
                        f"(league {pc(L['two'])}). They score {n1(f['paint_f'])} points a game in the paint ({rk_txt(*B.rank(per, t, 'paint_f'), sport)}), and get {n1(f['fta_g'])} free throws a game. "
                        + ("So it's threes and layups, without much in between." if f["tpar"] > L["tpar"] + .03 and f["paint_f"] > L["paint_f"] else
                           "So they live inside." if f["paint_f"] > L["paint_f"] + 4 else
                           "So they lean on the three, and their nights swing with it." if f["tpar"] > L["tpar"] + .04 else
                           "Nothing unusual about that mix.")})
    else:
        bl.append({"p": f"Opponents take {pc(f['o_tpar'])} of their shots from three against them (league {pc(L['o_tpar'])}) and make {pc(f['o_tp'])} (league {pc(L['o_tp'])}). Inside the arc they shoot "
                        f"{pc(f['o_two'])} (league {pc(L['o_two'])}). They allow {n1(f['paint_a'])} points a game in the paint ({rk_txt(*B.rank(per, t, 'paint_a', False), sport)}), and block {n1(f['blk_g'])} shots a game "
                        f"with {n1(f['stl_g'])} steals. "
                        + ("The number inside the arc is the one a defense controls most, and it's a real strength." if f["o_two"] - L["o_two"] <= -.012 else "The number inside the arc is the one a defense controls most, and it's a real part of the problem." if f["o_two"] - L["o_two"] >= .012 else
                           "Inside the arc they're about average, so the edge (or the problem) is elsewhere.")})
        luck = (L["o_tp"] - f["o_tp"]) * f["o_tpa_g"] * 3
        if abs(luck) > 1:
            bl.append({"p": f"One caution: opponents' three-point percentage is mostly outside a defense's control. At a league-average rate, {tm.short} would allow about {n1(abs(luck))} {'more' if luck > 0 else 'fewer'} points a game. "
                            + ("So part of this ranking is luck." if luck > 0 and best else f"So {'a good part' if abs(luck) > .4 * abs(gap) else 'a small part'} of this defense's problem is bad luck that should fade." if luck < 0 and not best else "")})
    # players
    pl = B.players(T, P, t, sport); rot = pl[(pl.g >= max(4, .4 * len(G))) & (pl.mpg >= 15)].head(8)
    if len(rot):
        bl.append({"h": "Who drives it" if best else "Who's involved"})
        lgts = lg_true_shooting(T, set(per))
        if off:
            bl.append(table(["Player", "Pts", "TS%", "Usage", "Ast"], [[r_.name, n1(r_.ppg), pc(r_.ts) if not math.isnan(r_.ts) else "-", f"{n1(r_.usg)}%", n1(r_.apg)] for r_ in rot.itertuples()]))
            top = rot.sort_values("usg", ascending=False).iloc[0]; cre = rot.sort_values("apg", ascending=False).iloc[0]; eff = rot[rot.mpg >= 20].sort_values("ts", ascending=False)
            txt = f"{top['name']} carries the biggest load ({n1(top.usg)}% usage, {n1(top.ppg)} points on {pc(top.ts)} true shooting; the league average is {pc(lgts)}). "
            if cre["name"] != top["name"]: txt += f"{cre['name']} runs the offense with {n1(cre.apg)} assists a game. "
            if len(eff): txt += (f"He's also the most efficient of the regulars." if eff.iloc[0]["name"] == top["name"] else f"The most efficient regular is {eff.iloc[0]['name']} at {pc(eff.iloc[0].ts)}.")
            bl.append({"p": txt})
        else:
            cols = ["Player", "Min", "Reb", "Stl", "Blk"] + (["Def. BPM"] if ADV else [])
            rows = []
            for r_ in rot.itertuples():
                row = [r_.name, n1(r_.mpg), n1(r_.rpg), n1(r_.spg), n1(r_.bpg)]
                if ADV:
                    q = (ADV.get("players") or {}).get(r_.pid); db = ((q or {}).get("s") or {}).get("dbpm")
                    row.append(sg(db[0]) if db and db[0] is not None else "-")
                rows.append(row)
            bl.append(table(cols, rows))
            rim = rot.sort_values("bpg", ascending=False).iloc[0]; hawk = rot.sort_values("spg", ascending=False).iloc[0]
            txt = f"The rim protector is {rim['name']} ({n1(rim.bpg)} blocks a game); the ball hawk is {hawk['name']} ({n1(hawk.spg)} steals). "
            if ADV:
                dd = [(r_.name, ((ADV.get('players') or {}).get(r_.pid) or {}).get('s', {}).get('dbpm')) for r_ in rot.itertuples()]
                dd = [(nm, v[0]) for nm, v in dd if v and v[0] is not None]
                if dd:
                    b0 = max(dd, key=lambda z: z[1]); w0 = min(dd, key=lambda z: z[1])
                    txt += f"By the box-score estimate of defensive impact (defensive Box Plus/Minus), {b0[0]} grades best ({sg(b0[1])}) and {w0[0]} worst ({sg(w0[1])}). A box score misses most of what happens on defense, so read that as a hint."
            bl.append({"p": txt})
    # trend
    rows_ = []
    for g in G.itertuples():
        pp = g.poss if g.poss else 1
        rows_.append((g.date, 100 * (g.pts if off else g.o_pts) / pp, g.opp))
    if len(rows_) >= 8:
        bl.append({"h": "Game by game"})
        bl.append({"chart": {"type": "bars", "title": f"{tm.place}: {'points scored' if off else 'points allowed'} per 100 possessions, every game", "y": f"per 100 vs the league's {n1(lg)}",
                             "bars": [{"x": pd.Timestamp(d).strftime("%b %-d"), "v": round(float(v - lg) * (1 if off else -1), 1), "tip": f"vs {tname(D, o)}: {n1(v)}"} for d, v, o in rows_[-20:]],
                             "note": f"Above zero: a better-than-average night for the {word}."}})
        good_n = sum(1 for _, v, _ in rows_ if (v > lg if off else v < lg))
        bl.append({"p": f"They've had a better-than-average {word} in {good_n} of {len(rows_)} games. Over the last ten the rating is {n1(l10[key])}, against {n1(val)} for the season"
                        + (": it's getting better." if (l10[key] > val + 2 if off else l10[key] < val - 2) else ": it's slipping." if (l10[key] < val - 2 if off else l10[key] > val + 2) else ": steady.")})
    # competition
    sp = splits(D, G, sport)
    gd_ = G[G.opp.map(lambda o: opp_power(D, o) > 0)]; fg_ = B.factors(gd_) if len(gd_) >= 3 else None
    if fg_:
        bl.append({"h": "Against good teams"})
        bl.append({"p": f"Against above-average teams, the {word} rates {n1(fg_[key])} per 100 (in {plural(len(gd_), 'game')}), against {n1(val)} overall. "
                        + (("It holds up against real competition." if (fg_[key] >= val - 2 if off else fg_[key] <= val + 2) else "It's been padded a little by weaker opponents.") if best else
                           ("It's even worse against good teams." if (fg_[key] < val - 2 if off else fg_[key] > val + 2) else "Good teams don't make it much worse; it's just not good."))})
    # how it compares, home and road, what lasts
    bl.append({"h": "How it compares"})
    top5 = sorted(per.items(), key=lambda kv: -kv[1][key] if (off == best) else kv[1][key])[:5]
    rows5 = [[str(i + 1), D["teams"][k]["s"], n1(v[key])] for i, (k, v) in enumerate(top5)]
    if t not in [k for k, _ in top5]: rows5.append([str(r), D["teams"][t]["s"], n1(val)])
    bl.append(table(["Rank", "Team", ("Offense" if off else "Defense") + " rating"], rows5))
    fh, fr = B.factors(G[G.home]), B.factors(G[~G.home])
    if fh and fr and fh["g"] >= 3 and fr["g"] >= 3:
        bl.append({"p": f"At home the {word} rates {n1(fh[key])}; on the road, {n1(fr[key])}. " + ("It travels." if abs(fh[key] - fr[key]) < 3 else
                        f"It's {'much ' if abs(fh[key] - fr[key]) >= 6 else ''}{'better' if (fh[key] > fr[key]) == off else 'worse'} at home, a gap worth watching when the schedule turns road-heavy.")})
    lk_ = lambda k: LR("nba", FKEY[k][0])
    bl.append({"h": "What lasts"})
    if all(lk_(k) is not None for k in ks):
        r_all = LR("nba", key); byr = sorted(ks, key=lambda k: -lk_(k))
        bl.append({"p": f"We compared the first and second halves of {LN('nba')} finished NBA seasons, team by team. For the {word} as a whole the correlation is {f2(r_all)} (1 would mean it carries over completely, 0 not at all). "
                        f"The parts: " + ", ".join(f"{FACT_TEXT[k][0]} {f2(lk_(k))}" for k in byr) + ". "
                        + (f"Their biggest edge, {FACT_TEXT[srt[0][0]][0]}, is one of the {'steadier' if lk_(srt[0][0]) >= np.median([lk_(k) for k in ks]) else 'shakier'} ones." if best else
                           f"Their biggest problem, {FACT_TEXT[srt[0][0]][0]}, is one of the {'steadier' if lk_(srt[0][0]) >= np.median([lk_(k) for k in ks]) else 'shakier'} ones, "
                           + ("so it probably won't fix itself." if lk_(srt[0][0]) >= np.median([lk_(k) for k in ks]) else "so some of it should come back without any change."))
                        + (f" Three-point shooting is the wild card: {f2(LR('nba', 'tp'))} for a team's own percentage." if off else f" Opponents' three-point percentage hardly carries over at all ({f2(LR('nba', 'o_tp'))}).")
                        + (" (Those are NBA numbers; we haven't measured this league the same way.)" if sport != "nba" else "")})
        if sport == "nba" and m["gp"] >= 15:
            e_ = lg + carry(r_all, m["gp"]) * (val - lg)
            bl.append({"p": f"Put together with how many games they've played, the best guess for this {word} over the rest of the season is about {n1(e_)} points per 100 possessions: still {'better' if (e_ > lg) == off else 'worse'} than average, just not by as much."})
    # what it means
    bl.append({"h": "What it means"})
    bl.append({"p": f"Give an average team this {word} and an average {'defense' if off else 'offense'}, and it would win about {round(win_exp(gap, sport) * SEASON_G[sport])} of {SEASON_G[sport]} games instead of {round(SEASON_G[sport] / 2)}. {tm.Short} are {m['rec']} and {ordn(m['rk'])} in BFS Power, "
                    + (f"and the other end is {rk_txt(*B.rank(per, t, 'drtg' if off else 'ortg', high=not off), sport)}." )})
    bl.append({"p": ("What could change it: " + ("an injury to one of the players above, or a cold month from three." if off else
                                                  "opponents making more of their threes, or an injury to one of the players above.")) if best else
                    f"What would fix it? Start with {FACT_TEXT[srt[0][0]][0]}. {FIX[srt[0][0]]} Getting only that back to league average would be worth {n1(-srt[0][1])} of the {n1(abs(gap))} points."})
    nl_ = next_line(D, t, sport)
    if nl_: bl.append({"p": nl_})
    bl.append(learn_block(sport))
    nm_ = tm.Short if sport != "ncaam" else tm.Full
    title = (pick(sid + "t", f"How {tm.short} built {'the best ' + word if r == 1 else 'one of the best ' + word + 's'} in {LEAGUE[sport]}", f"Inside {poss_(tm.short)} {word}, {'the best' if r == 1 else 'one of the best'} in {LEAGUE[sport]}")
             if best else pick(sid + "t", f"Why {poss_(tm.short)} {word} doesn't work, piece by piece", f"What's broken in {poss_(tm.short)} {word}"))
    dek = (f"{n1(val)} points per 100 possessions, {rk_txt(r, n_, sport)}. The four factors, the shot profile, the players, the trend and the luck." )
    return story(sid, sport, "deep", title, dek, bl, team=t, sub="unit", fact=f"{side}-{t}")


# ------------------------------------------------------------------------------------------------ 5. breakout (or slump): a player against his own past
def breakout_story(sport, D, T, P, per, L, ADV, story, NOW, used, FAN=None):
    if not ADV or sport != "nba": return None
    H = ADV.get("hist") or {}; cols = H.get("cols") or []; ix = {c: i for i, c in enumerate(cols)}
    if "BPM" not in ix: return None
    cands = []
    for pid, q in (ADV.get("players") or {}).items():
        s_ = q.get("s") or {}
        if not q.get("q") or not s_.get("bpm") or s_["bpm"][0] is None or q.get("tm") not in {D["teams"][t]["ab"]: t for t in D["teams"]}: continue
        rows = [r_ for r_ in (H.get("rows") or {}).get(pid, []) if r_[0] != ADV.get("season") and (r_[ix["GP"]] or 0) >= 30 and r_[ix["BPM"]] is not None]
        if len(rows) < 2: continue
        prev = rows[-1]; base = np.mean([r_[ix["BPM"]] for r_ in rows[-3:]])
        d = s_["bpm"][0] - base
        if f"breakout-{pid}" in used: continue
        bx = P[(P.pid == pid) & P.played]
        if len(bx) < 12 or bx["min"].mean() < 24: continue          # a real role: BPM in short minutes is too noisy to build a story on
        cands.append((abs(d), d, pid, q, prev, rows, base))
    if not cands: return None
    z, d, pid, q, prev, rows, base = max(cands, key=lambda c_: c_[0])
    if z < 2.5: return None
    up = d > 0; s_ = q["s"]; name = q["n"]; sur = surname(name)
    t = next(k for k, v in D["teams"].items() if v["ab"] == q["tm"]); tm = Tm(D, t, sport)
    pl = B.players(T, P, t, sport); me = pl[pl.pid == pid]
    sid = f"deep-{sport}-breakout-{pid}-{NOW.strftime('%Y%m%d')}"
    bl = []
    bl.append({"p": f"{name} has a Box Plus/Minus of {sg(s_['bpm'][0])} this season (better than {min(99, round(s_['bpm'][1]))}% of qualified players). Over his previous {plural(min(3, len(rows)), 'full season')} he averaged {sg(base)}. "
                    + (f"That's a jump of {n1(d)} points, one of the biggest in the league." if up else f"That's a drop of {n1(-d)} points, one of the steepest in the league.")})
    bl.append({"p": pick(sid + "h", ("Did he get better, or did he get more shots? Those aren't the same thing, and the numbers can tell them apart." if up else
                                     "Age, role and confidence are the usual explanations. The numbers are more specific."),
                         "Here's what changed, season against season, and whether it's likely to hold.")})
    tr = [[r_[0], r_[ix["Team"]], str(r_[ix["GP"]]), n1(r_[ix["MPG"]]), pc(r_[ix["TS%"]]) if r_[ix["TS%"]] else "-", n1(r_[ix["USG%"]]) + "%" if r_[ix.get("USG%", 0)] else "-", sg(r_[ix["BPM"]])] for r_ in rows[-4:]]
    tr.append([ADV.get("season", "now"), q["tm"], str(q.get("gp", "")), n1(me.iloc[0].mpg) if len(me) else "-", pc(s_["ts"][0]) if s_.get("ts") else "-", n1(s_["usg"][0]) + "%" if s_.get("usg") else "-", sg(s_["bpm"][0])])
    if s_["bpm"][0] > max(r_[ix["BPM"]] for r_ in rows): bl.append({"p": f"It's also his best Box Plus/Minus of any season in BFS's records for him, which go back to {rows[0][0]}."})
    bl.append({"h": "Season by season"})
    bl.append(table(["Season", "Team", "GP", "Min", "TS%", "Usage", "BPM"], tr))
    bl.append({"h": "What changed"})
    dts = (s_["ts"][0] - prev[ix["TS%"]]) if s_.get("ts") and prev[ix["TS%"]] else 0
    dus = (s_["usg"][0] - prev[ix["USG%"]]) if s_.get("usg") and prev[ix.get("USG%", 0)] else 0
    dob = (s_.get("obpm", [0])[0] or 0) - (prev[ix["OBPM"]] or 0) if "OBPM" in ix else 0
    ddb = (s_.get("dbpm", [0])[0] or 0) - (prev[ix["DBPM"]] or 0) if "DBPM" in ix else 0
    txt = f"Against last season: true shooting {sg(100 * dts)} points, usage {sg(dus)} points, offensive BPM {sg(dob)} and defensive BPM {sg(ddb)}. "
    if up:
        txt += ("The big gain is efficiency: he's making more of what he shoots." if dts > .03 else
                "The big gain is role: he's using more possessions and holding his efficiency, which is hard to do." if dus > 3 and dts > -.01 else
                "Most of the gain is on defense, the part box scores capture least, so treat it with a little caution." if ddb > dob else
                "The gain is spread across the board.")
    else:
        txt += ("The big drop is efficiency: the same shots aren't going in. That's partly luck and usually recovers somewhat." if dts < -.03 else
                "He's being asked to do more, and the extra possessions are the hard ones." if dus > 3 else
                "Most of the drop is on defense." if ddb < dob else "The decline is spread across the board.")
    bl.append({"p": txt})
    if len(me):
        r0 = me.iloc[0]
        bl.append({"p": f"This season: {n1(r0.ppg)} points, {n1(r0.rpg)} rebounds and {n1(r0.apg)} assists in {n1(r0.mpg)} minutes, on {pc(r0.ts)} true shooting."
                        + (f" With him on the floor, {tm.short} are {sg(r0.on)} per 48 minutes; with him off, {sg(r0.off)}." if "on" in r0 and not math.isnan(r0.get("on", float('nan'))) and not math.isnan(r0.get("off", float('nan'))) else "")})
    if len(me):
        r0 = me.iloc[0]; mine = P[(P.pid == pid) & P.played].sort_values("date")
        if len(mine) >= 12:
            l10 = mine.tail(10); ts10 = l10.pts.sum() / max(2 * (l10.fga.sum() + .44 * l10.fta.sum()), 1)
            bl.append({"h": "Lately"})
            bl.append({"p": f"Over his last ten games: {n1(l10.pts.mean())} points, {n1((l10.orb + l10.drb).mean())} rebounds and {n1(l10.ast.mean())} assists in {n1(l10['min'].mean())} minutes, on {pc(ts10)} true shooting. "
                            + ("He's still climbing." if l10.pts.mean() > r0.ppg + 2 and up else "He's cooled a little from his early pace." if l10.pts.mean() < r0.ppg - 2 and up else
                               "He's started to come out of it." if l10.pts.mean() > r0.ppg + 2 and not up else "There's no sign of a turnaround yet." if not up else "It's holding steady.")})
            best_ = mine.sort_values("pts", ascending=False).iloc[0]
            bl.append({"p": f"His best night: {int(best_.pts)} points on {nice_date(best_.date)}. He's scored 20 or more in {int((mine.pts >= 20).sum())} of {len(mine)} games, and 30 or more in {int((mine.pts >= 30).sum())}."})
        allb = sorted(((v.get('s') or {}).get('bpm', [None])[0] or -99 for v in (ADV.get('players') or {}).values() if v.get('q')), reverse=True)
        rkb = 1 + sum(1 for v in allb if v > s_["bpm"][0])
        bl.append({"p": f"Among the {len(allb)} qualified players, his Box Plus/Minus ranks {ordn(rkb)}. " + (f"That's the top {max(1, math.ceil(100 * rkb / len(allb)))}%." if rkb <= len(allb) / 2 else "That's the bottom half of the list.")})
    bl.append({"h": "Will it last?"})
    q_ = (LASTS.get("bpm") or {}).get("up" if up else "down")
    bl.append({"p": ((f"We looked for every {'jump' if up else 'drop'} of 3 points or more in BFS's player history. The {q_[0]} players who had one, and kept a real role, held on to {round(100 * q_[1])}% of it the next season on average, and {round(100 * q_[2])}% of them kept at least half. "
                      + ("That leaves out anyone who lost his minutes, so the true figure is a bit lower. " if up else "So drops like this usually stick more than fans hope. ")) if q_ else "")
                     + f"This is his {ordn(len(rows) + 1)} season with enough minutes to judge."})
    if len(me):
        r0 = me.iloc[0]
        if "onoff" in r0 and not math.isnan(r0.get("onoff", float("nan"))) and (r0.onoff > 0) != up:
            bl.append({"p": f"One caution: the plus-minus doesn't fully agree. {tm.Short} have been {'better' if r0.onoff < 0 else 'worse'} with him on the bench ({sg(r0.onoff)} on/off). "
                            "Box Plus/Minus is built from his own box score; on/off reflects the lineups around him. When the two disagree, trust neither of them completely."})
        mine = P[(P.pid == pid) & P.played]
        tpa = mine.tpa.sum() / max(mine.fga.sum(), 1); tp_ = mine.tpm.sum() / max(mine.tpa.sum(), 1); ftr = mine.fta.sum() / max(mine.fga.sum(), 1)
        bl.append({"h": "How he's scoring"})
        bl.append({"p": f"{pc(tpa, 0)} of his shots are threes, and he's making {pc(tp_)} of them; he gets {n1(ftr, 2)} free-throw attempts per shot. He's started {int(r0.gs)} of his {int(r0.g)} games. "
                        + (f"A three-point percentage that high on real volume is the part most likely to cool." if tp_ > .41 and mine.tpa.sum() >= 80 else
                           f"His three-point percentage is ordinary, so the gains aren't riding on hot shooting." if up and mine.tpa.sum() >= 60 else "")})
    if FAN:
        fp = next((p for p in FAN.get("players") or [] if str(p.get("id")) == str(pid)), None)
        if fp and fp.get("rk_p"):
            bl.append({"h": "The fantasy angle"})
            bl.append({"p": f"In ESPN points leagues he's averaging {n1(fp.get('fp', 0))} fantasy points a game, {ordn(fp['rk_p'])} among the players BFS ranks for the rest of the season, and he's rostered in {n1(fp.get('own') or 0, 0)}% of ESPN leagues."
                            + (" If he's on your waiver wire, he shouldn't be." if up and (fp.get("own") or 0) < 60 else "")})
    mpg_ = me.iloc[0].mpg if len(me) else 30
    g_ = int(me.iloc[0].g) if len(me) else D["teams"][t]["gp"]; wins = abs(d) * mpg_ / 48 * 2.7 * g_ / 82          # his games, not the team's
    bl.append({"h": "What it means for " + tm.short})
    bl.append({"p": f"{tm.Short} are {D['teams'][t]['rec']} and {ordn(D['teams'][t]['rk'])} in BFS Power. By the same math that turns Box Plus/Minus into wins (value over replacement), a {n1(abs(d))}-point change in his "
                    f"{n1(mpg_)} minutes a night is worth about {n1(wins)} wins {'to' if up else 'against'} them over the {g_} games he's played."})
    bl.append(learn_block(sport))
    cmax = max(r_[ix["BPM"]] for r_ in rows)
    if up and base >= 1.5:
        title = (f"{name} has found another level. Here's what changed" if s_["bpm"][0] > cmax else f"{name} is playing like his best self again. Here's what changed")
    elif up:
        title = pick(sid + "t", f"{poss_(name)} breakout, checked season by season", f"Is {poss_(name)} breakout for real? The numbers, season by season")
    else:
        title = pick(sid + "t", f"What happened to {name}? A season-by-season look", f"Where {poss_(name)} numbers went")
    dek = f"Box Plus/Minus {sg(s_['bpm'][0])}, against {sg(base)} over his previous seasons. What changed, and whether it lasts."
    s = story(sid, sport, "deep", title, dek, bl, team=t, sub="breakout", fact=f"breakout-{pid}", player={"id": pid, "n": name, "hs": hs(sport, pid)})
    return s


# ------------------------------------------------------------------------------------------------ entry
def words(s): return sum(len(b["p"].split()) for b in s["blocks"] if "p" in b)


def bb_deep(sport, D, story, NOW, sdv, old, ADV=None, FAN=None, want=("without", "diagnosis", "hidden")):
    return [s for s in _bb_deep(sport, D, story, NOW, sdv, old, ADV, FAN, want) if words(s) >= 330]   # a thin piece is not a deep dive


def _bb_deep(sport, D, story, NOW, sdv, old, ADV=None, FAN=None, want=("without", "diagnosis", "hidden")):
    """the deep pieces for one basketball league: at most one of each kind a day (Eastern), subjects not repeated for weeks.
    A piece already published today is left alone (its id carries the date), so nothing is written twice."""
    T, P = B.load(sport, D["season"], sdv)
    if T is None: return []
    teams = set(D["teams"])
    L, per = B.league(T, teams)
    if not per: return []
    def age(s): return (NOW - datetime.datetime.fromisoformat(s.get("first", s["at"]))).total_seconds() / 86400
    TD = NOW.strftime('%Y%m%d'); now_ = lambda s: str(s["id"]).endswith(TD)      # today's piece (rewritten in place); anything older is a past one
    recent = [s for s in old if s.get("sport") == sport and s.get("kind") == "deep"]
    # a piece already published today is rewritten on the same subject (same id), so its numbers and wording stay current
    today = {s.get("sub"): s for s in sorted(recent, key=lambda s: s.get("first", s["at"])) if now_(s)}
    done = set()
    covered = lambda days: {s.get("team") for s in recent if age(s) < days}
    facts_used = {s.get("fact") for s in recent if s.get("sub") == "hidden" and not now_(s) and age(s) < 30}
    kinds_used = {str(s.get("fact", "")).split("-")[0] for s in recent if s.get("sub") == "hidden" and not now_(s) and age(s) < 5}
    pool = teams if sport != "ncaam" else {t for t in teams if D["teams"][t]["rk"] <= 80}
    out = []
    taken = set()
    if "without" in want and "without" not in done:
        cands = []
        cov = {s.get("team") for s in recent if s.get("sub") == "without" and age(s) < 21}
        tw = today.get("without")
        for t in pool:
            if tw and t != tw.get("team"): continue
            if not tw and (t in cov or t not in per): continue
            for a in B.absences(T, P, t, sport, NOW.date()):
                if tw and a[0] != (tw.get("player") or {}).get("id"): continue
                try:
                    s = without_story(sport, D, T, P, per, L, t, a, FAN, ADV, story, NOW)
                    if s: cands.append(s)
                except Exception:
                    import traceback; traceback.print_exc()
        if cands:
            b = max(cands, key=lambda s: s["score"])
            if b["score"] >= 3 or tw: out.append(b); taken.add(b["team"])
    if "diagnosis" in want and "diagnosis" not in done:
        cov = covered(14) | {s.get("team") for s in recent if s.get("sub") == "diagnosis" and age(s) < 35} | taken
        mode = "bad" if NOW.date().toordinal() % 2 == 0 else "good"
        cand = []
        MAJOR = ("Atlantic Coast", "Southeastern", "Big Ten", "Big 12", "Big East")
        dpool = pool if sport != "ncaam" else {t for t in teams if D["teams"][t]["rk"] <= 80 or any(c in (D["teams"][t].get("conf") or "") for c in MAJOR)}
        td = today.get("diagnosis")
        if td: mode = "good" if any(w in td["title"] for w in ("got this good", "keep winning", "what's real", "getting better")) else "bad"
        for t in dpool:
            if td and t != td.get("team"): continue
            if not td and (t in cov or t not in per or D["teams"][t]["gp"] < 10): continue
            G = B.games_of(T, t)
            if len(G) < 10: continue
            f_all = per[t]; f10 = B.factors(G.tail(8)); f0 = B.factors(G.iloc[:-8]) if len(G) >= 16 else None
            trend = (f10["net"] - f0["net"]) if f0 else 0.0          # recent form against the rest of the season
            P_ = D["teams"][t]["P"]
            # a bad team or a team in a real slide (by its own results, not by a rating catching up); a good team or a real surge
            wp = D["teams"][t]["w"] / max(D["teams"][t]["gp"], 1); w8 = f10["w"] / max(f10["g"], 1)
            # only a team that is actually struggling (below average, a losing record, or a real slide with a losing recent record)
            # gets the "what's wrong" piece, and only a team that is actually good (or surging and winning) gets the other one
            if not td and mode == "bad" and not (P_ < 0 or wp < .45 or (trend <= -8 and w8 <= .5)): continue
            if not td and mode == "good" and not ((P_ > 0 and wp >= .6) or (trend >= 8 and w8 >= .6)): continue
            sc = (max(0, -P_) * .6 + max(0, -trend) * .35 + (.45 - wp) * 10) if mode == "bad" else (max(0, P_) * .6 + max(0, trend) * .35)
            if sport == "ncaam": sc *= (1 if D["teams"][t]["rk"] <= 40 else .6)
            cand.append((sc, t))
        if cand:
            sc, t = max(cand)
            try:
                s = diagnosis_story(sport, D, T, P, per, L, t, ADV, FAN, story, NOW, mode)
                if s: out.append(s); taken.add(t)
            except Exception:
                import traceback; traceback.print_exc()
    if "hidden" in want and "hidden" not in done:
        th = today.get("hidden")
        F = hidden_facts(sport, D, T, P, per, L)
        F = [f for f in F if f[0] == th.get("fact")] if th else [f for f in F if f[0] not in facts_used and f[4] not in kinds_used and f[2] in pool and f[2] not in taken]
        F.sort(key=lambda f: -f[1])
        for f in F[:4]:
            if f[1] < 1.8 and not th: break
            try:
                s = hidden_story(sport, D, T, P, per, L, f, ADV, story, NOW)
                if s: out.append(s); break
            except Exception:
                import traceback; traceback.print_exc()
    # an offense or a defense (alternating by day; the best and the worst take turns), and a player's breakout or slump
    tu = today.get("unit"); side = "offense" if NOW.date().toordinal() % 2 == 0 else "defense"; best = (NOW.date().toordinal() // 2) % 2 == 0
    if tu: side, tt_ = str(tu.get("fact", "offense-")).split("-", 1); best = "doesn't work" not in tu["title"] and "broken" not in tu["title"]
    usedu = {s.get("fact") for s in recent if s.get("sub") == "unit" and not now_(s) and age(s) < 30}
    key = "ortg" if side == "offense" else "drtg"
    upool = [t for t in pool if t in per and t not in taken and f"{side}-{t}" not in usedu and D["teams"][t]["gp"] >= 10]
    if tu: upool = [tu.get("team")] if tu.get("team") in per else []
    if upool:
        hi = (side == "offense") == best
        t = max(upool, key=lambda t: per[t][key] if hi else -per[t][key])
        try:
            s = unit_story(sport, D, T, P, per, L, t, side, best, ADV, story, NOW)
            if s: out.append(s); taken.add(t)
        except Exception:
            import traceback; traceback.print_exc()
    tb = today.get("breakout")
    usedb = {s.get("fact") for s in recent if s.get("sub") == "breakout" and not now_(s) and age(s) < 45}
    try:
        s = breakout_story(sport, D, T, P, per, L, ADV, story, NOW, set() if tb else usedb, FAN)
        if s and (not tb or s["id"] == tb["id"]): out.append(s)
    except Exception:
        import traceback; traceback.print_exc()
    return out
