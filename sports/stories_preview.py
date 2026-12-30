"""BFS game previews: the best game coming up in each league, broken down the way an analyst would.

What a preview works out, all from the season's data: where the edge comes from (each team's BFS Power, the building, who is
out), what happens when each side has the ball (offense against that defense, with league ranks), the one mismatch in the box
scores most likely to decide it (four factors in basketball, shots and goaltending in hockey), the players who drive each
team, rest and the season series, and how often underdogs like this one have actually won. A part with no data is left out.
"""
import datetime
import numpy as np, pandas as pd
from .games import T0, ET
from .model import bend
from .stories_more import pick

UNIT = {"nba": "points", "wnba": "points", "nhl": "goals", "mlb": "runs", "ncaam": "points", "ncaaf": "points", "nfl": "points"}
LG = {"nba": "the NBA", "wnba": "the WNBA", "nhl": "the NHL", "mlb": "the majors", "ncaam": "the country", "ncaaf": "the country", "nfl": "the NFL"}
PLACE = {"nba": "a neutral court", "wnba": "a neutral court", "ncaam": "a neutral court", "nhl": "neutral ice", "mlb": "a neutral field", "nfl": "a neutral field", "ncaaf": "a neutral field"}
MOTIVE = {"nba": "The building", "wnba": "The building", "ncaam": "The home floor", "nhl": "Home ice", "mlb": "Home field", "nfl": "Home field", "ncaaf": "Home field"}
HAVE = {"nba": "has the ball", "wnba": "has the ball", "ncaam": "has the ball", "nhl": "has the puck", "mlb": "is at bat", "nfl": "has the ball", "ncaaf": "has the ball"}


def rnd(x, n=1):
    k = 10 ** n
    return np.sign(x) * np.floor(abs(x) * k + .5 + 1e-9) / k
def n1(x, n=1): return f"{rnd(float(x), n):.{n}f}"
def sg(x, n=1): return f"{rnd(float(x), n):+.{n}f}" if rnd(float(x), n) != 0 else f"{0:.{n}f}"
def pc(x, n=0): return f"{rnd(100 * float(x), n):.{n}f}%"
def cap(t): return t[:1].upper() + t[1:]
def poss(n): return n + ("'" if n.endswith("s") else "'s")
def ordn(n): return f"{n}{'th' if 10 <= n % 100 <= 20 else {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th')}"
def names(L): return L[0] if len(L) == 1 else " and ".join(L) if len(L) == 2 else ", ".join(L[:-1]) + " and " + L[-1]
def best(r): return "best" if r == 1 else f"{ordn(r)}-best"


class Side:
    """one team in a sentence: 'the Lakers' take plural verbs, 'Duke' singular"""
    def __init__(self, D, t, sport):
        m = D["teams"][t]; self.t, self.m = t, m; col = sport in ("ncaam", "ncaaf")
        self.s = m.get("s") or m["n"]; self.full = m["n"]; self.name = self.s if col else "the " + self.s; self.Name = cap(self.name); self.col = col
    def v(self, one, many): return one if self.col else many


def ranks(D, k, high=True):
    L = sorted((t for t in D["order"] if D["teams"][t].get(k) is not None), key=lambda t: -D["teams"][t][k] if high else D["teams"][t][k])
    return {t: i + 1 for i, t in enumerate(L)}, len(L)


def log(D, t):
    """this season's finished games for t, oldest first: (t, opponent, at home, neutral, margin)"""
    out = []
    for gid, tt, h, a, hs, as_, p, post, neu in D["games"]:
        if t in (h, a) and hs is not None and as_ is not None: out.append((tt, a if h == t else h, h == t, neu, (hs - as_) * (1 if h == t else -1), max(hs, as_), min(hs, as_)))
    return sorted(out, key=lambda x: x[0])


# ------------------------------------------------------------------------------------------------ box-score matchups
FF = {  # factor: (own number, the opponent's side of it, is more better for the offense, how the offense reads, how the defense reads)
    "eFG%": ("shooting", True, "{O} {shoot} {ov} (effective field-goal percentage, {or_} in {lg})", "{D} let opponents shoot {dv} ({dr} at stopping it)"),
    "TOV%": ("ball security", False, "{O} {turn} it over on {ov} of possessions ({or_} in {lg})", "{D} {force} a turnover on {dv} ({dr})"),
    "ORB%": ("the offensive glass", True, "{O} {get} back {ov} of {its} own misses ({or_} in {lg})", "{D} {give} up an offensive rebound on {dv} of opponents' misses ({dr} at preventing them)"),
    "FT/FGA": ("the foul line", True, "{O} {make} {ov} free throws per shot attempt ({or_} in {lg})", "{D} {allow} {dv} ({dr} at keeping teams off the line)"),
}


def four_table(BX, four):
    """each team's four factors on offense and what it allows, with league ranks"""
    R = {}
    for t, g in BX.groupby("team"):
        o = four(g); s = g.sum(numeric_only=True); op = s.o_fga + .44 * s.o_fta + s.o_tov
        R[t] = {"o": {k: o[k] for k in FF}, "d": {"eFG%": o["Opp eFG%"], "TOV%": s.o_tov / op, "ORB%": s.o_orb / (s.o_orb + s.drb), "FT/FGA": s.o_ftm / s.o_fga}, "n": len(g)}
    T = pd.DataFrame({(t, w, k): [v] for t, r in R.items() for w in "od" for k, v in r[w].items()}).T.reset_index(); T.columns = ["t", "w", "k", "v"]
    T["better"] = [(1 if FF[k][1] else -1) * (1 if w == "o" else -1) for w, k in zip(T.w, T.k)]
    T["rk"] = (T.v * T.better).groupby([T.w, T.k]).rank(ascending=False, method="min").astype(int)
    T["z"] = (T.v * T.better).groupby([T.w, T.k]).transform(lambda x: (x - x.mean()) / (x.std() or 1))
    return {(r.t, r.w, r.k): (r.v, r.rk, r.z) for r in T.itertuples()}, R


def fmt(k, v): return n1(v, 2) if k == "FT/FGA" else pc(v, 1)


def factor_edges(FT, o, d):
    """how much better (+) or worse (-) than an average offense o should be against d in each factor, in standard deviations"""
    W = {"eFG%": 1.0, "TOV%": .75, "ORB%": .6, "FT/FGA": .45}
    return sorted(((W[k] * (FT[(o, "o", k)][2] - FT[(d, "d", k)][2]), k) for k in FF if (o, "o", k) in FT and (d, "d", k) in FT), key=lambda x: -abs(x[0]))


def factor_line(FT, k, O, Dd, lg):
    ov, or_, _ = FT[(O.t, "o", k)]; dv, dr, _ = FT[(Dd.t, "d", k)]; w = FF[k]
    f = dict(its=O.v("its", "their"), O=O.name, D=Dd.name, ov=fmt(k, ov), dv=fmt(k, dv), or_=ordn(or_), dr=ordn(dr), lg=lg, shoot=O.v("shoots", "shoot"), turn=O.v("turns", "turn"), force=Dd.v("forces", "force"),
             get=O.v("gets", "get"), give=Dd.v("gives", "give"), make=O.v("makes", "make"), allow=Dd.v("allows", "allow"))
    return cap(w[2].format(**f)) + "; " + w[3].format(**f).replace(" let ", Dd.v(" lets ", " let ")) + "."


def hockey_rows(BX):
    g = BX.groupby("team").sum(numeric_only=True); n = BX.groupby("team").size()
    d = pd.DataFrame({"sf": g.sog / n, "sa": g.o_sog / n, "sh": (g.sog - g.o_sv) / g.sog, "sv": g.sv / g.o_sog, "ss": g.sog / (g.sog + g.o_sog)})
    r = pd.DataFrame({k: d[k].rank(ascending=(k == "sa"), method="min").astype(int) for k in d}); return d, r


# ------------------------------------------------------------------------------------------------ people
def key_players(sport, D, S_, F, ADV):
    """(sentence about who drives the team, [who is out or in doubt]) from the fantasy file and the advanced stats"""
    ab = S_.m.get("ab")
    if sport == "nfl" and ADV:
        Q = [p for p in ADV["players"].values() if p.get("tm") == ab and p.get("pos") == "QB" and p.get("q")]
        if Q:
            q = max(Q, key=lambda p: p["gp"]); e = q["s"].get("epa_db"); c = q["s"].get("cpoe")
            if e:
                return (f"{q['n']} is worth {sg(e[0], 2)} expected points per dropback, better than {e[1]}% of qualified quarterbacks"
                        + (f", and his completion rate is {n1(abs(c[0]))} points {'above' if c[0] >= 0 else 'below'} what his throws usually get" if c else "")), []
        return "", []
    if not F: return "", []
    P = [p for p in F["players"] if p.get("tm") == ab and (p.get("gp") or 0) >= 3 and p.get("season")]
    if not P: return "", []
    out = [p for p in P if (p.get("inj") or "") in ("OUT", "INJURY_RESERVE", "SUSPENSION") and (p.get("own") or 0) >= 25]
    doubt = [p for p in P if p.get("inj") == "DAY_TO_DAY" and (p.get("own") or 0) >= 50]
    ok = [p for p in P if p not in out]; line = ""
    if sport in ("nba", "wnba") and ok:
        a = max(ok, key=lambda p: p["season"].get("PTS") or 0); s = a["season"]; b = ((ADV or {}).get("players") or {}).get(str(a["id"]), {}).get("s", {}).get("ts")
        top_ = max(P, key=lambda p: p["season"].get("PTS") or 0); line = (f"with {top_['n']} out, {a['n']} is the top scorer available, at" if top_ in out else f"{a['n']} leads the way at") + f" {n1(s['PTS'])} points, {n1(s.get('REB', 0))} rebounds and {n1(s.get('AST', 0))} assists a game" + (f" on {pc(b[0], 1)} true shooting" if b else "")
        h = [p for p in ok if p is not a and p.get("fp_l15") and p.get("fp_s") and (p.get("own") or 0) >= 40 and p["fp_l15"] - p["fp_s"] >= 5]
        if h: x = max(h, key=lambda p: p["fp_l15"] - p["fp_s"]); line += f", and {x['n']} has been the hot hand over the last two weeks"
    elif sport == "nhl":
        sk = [p for p in ok if p.get("grp") != "g"]; g = [p for p in ok if p.get("grp") == "g"]
        if sk:
            a = max(sk, key=lambda p: (p["season"].get("G") or 0) + (p["season"].get("A") or 0)); s = a["season"]
            tot = lambda k: int(round((s.get(k) or 0) * (a["gp"] if (s.get("G") or 0) < 3 and (s.get("A") or 0) < 3 else 1)))
            line = f"{a['n']} leads the scoring with {tot('G')} goals and {tot('A')} assists in {a['gp']} games"
        if g:
            q = max(g, key=lambda p: p["gp"]); sv = q["season"].get("SV%")
            if sv: line += f"{', and ' if line else ''}{q['n']} has the most starts in net, with a {n1(sv, 3).lstrip('0')} save percentage"
    def tag(p): v = p["season"]; return p["n"] + (f" ({n1(v['PTS'])} points a game)" if sport in ("nba", "wnba") and v.get("PTS") else "")
    miss = [tag(p) for p in sorted(out, key=lambda p: -(p.get("fp_s") or 0))[:3]]
    return line, [("out", miss), ("day-to-day", [p["n"] for p in sorted(doubt, key=lambda p: -(p.get("fp_s") or 0))[:3]])]


def beyond(D, g, sport, tot, H, A, fav):
    """the rating gap turned into a chance, and what moved the final number away from it (said when they are five points or more apart)"""
    M = D.get("model") or {}
    if not M.get("s"): return ""
    q = 1 / (1 + float(np.exp(-bend(M["s"] * tot, M.get("bend"))))); p = g["p"]
    if abs(p - q) < .05: return ""
    lw = (M.get("lines") or {}).get("w") or {}; line_only = bool(g.get("ln")) and not any(lw.get(k) for k in ("a", "d", "lin", "pen", "rot"))
    more = ["how good each roster has been (player by player)" + (", tonight's starting pitchers" if sport == "mlb" else "")] if M.get("ro") and not line_only else []
    if (sport == "ncaaf" and g.get("line")) or (sport == "nfl" and g.get("spread") is not None) or line_only: more.append("the betting line")
    if g.get("out") and sport == "nhl": more.append("who's missing")
    if any(M.get("c") or []): more.append("each team's rest")
    if not more: return ""
    S0 = H if q >= .5 else A; qf = max(q, 1 - q); same = (q >= .5) == (p >= .5)
    head = f" By itself, that gap would make {S0.name} a {pc(qf)} favorite." if qf >= .515 else " By itself, that gap would make this close to a coin flip."
    end = (f"which {'lifts' if max(p, 1 - p) > qf else 'pulls'} it {'to' if max(p, 1 - p) > qf else 'back to'} {pc(max(p, 1 - p))}." if same or qf < .515 else f"and that turns it around: {fav.name} at {pc(max(p, 1 - p))}.")
    return head + f" The final number also counts {more[0] if len(more) == 1 else ' and '.join(more) if len(more) == 2 else ', '.join(more[:-1]) + ' and ' + more[-1]}, " + end


# ------------------------------------------------------------------------------------------------ the preview
def preview(sport, D, story, BX=None, four=None, F=None, ADV=None, but=()):
    T = D["teams"]; big = sport in ("nfl", "ncaaf")
    nx = [g for g in D["next"] if g.get("p") is not None and g["h"] in T and g["a"] in T and g.get("state", "pre") == "pre" and g["t"] <= D["asof"] + (7 if big else 1.2)]
    nx = [g for g in nx if g["id"] not in but]
    if not nx: return None
    g = max(nx, key=lambda g: T[g["h"]]["P"] + T[g["a"]]["P"] - (30 if UNIT[sport] == "points" else 5) * abs(g["p"] - .5))
    H, A = Side(D, g["h"], sport), Side(D, g["a"], sport); u = UNIT[sport]; neu = bool(g.get("neu")); d2 = 1 if u == "points" else 2; lg = LG[sport]
    when = (pd.Timestamp(g["date"]).tz_convert(ET) if g.get("date") else (T0 + pd.Timedelta(days=float(g["t"]))).tz_convert(ET).round("min")).strftime("%A, %B %-d, %-I:%M %p ET")
    fav, dog = (H, A) if g["p"] >= .5 else (A, H); pf = max(g["p"], 1 - g["p"]); sid = f"{sport}-preview-{g['id']}"
    OR, _ = ranks(D, "off"); DR, _ = ranks(D, "def"); SR, _ = ranks(D, "sos"); at = "vs" if neu else "at"
    h_ = 0 if neu else (D.get("model") or {}).get("hfa") or 0; gap = H.m["P"] - A.m["P"]; tot = gap + h_
    LA, LH = log(D, A.t), log(D, H.t)

    # the angle: the thing about this game that isn't true of most games
    ang = []
    for o, dd in ((A, H), (H, A)):
        if OR.get(o.t, 99) <= 5 and DR.get(dd.t, 99) <= 5:
            ang.append((10 - OR[o.t] - DR[dd.t], f"{poss(o.name)} offense against {poss(dd.name)} defense",
                        f"It's strength on strength: {poss(o.name)} offense is the {best(OR[o.t])} in {lg} after adjusting for opponents, and {poss(dd.name)} defense is the {best(DR[dd.t])}."))
    if A.m["rk"] <= 10 and H.m["rk"] <= 10: ang.append((4 - (A.m["rk"] + H.m["rk"]) / 10, f"No. {min(A.m['rk'], H.m['rk'])} against No. {max(A.m['rk'], H.m['rk'])}", f"Both teams are in the top 10 of BFS Power, {A.name} at No. {A.m['rk']} and {H.name} at No. {H.m['rk']}."))
    def run(S_): k = S_.m.get("strk") or ""; return (k[0], int(k[1:])) if len(k) > 1 and k[1:].isdigit() else ("", 0)
    for S_, O_ in ((A, H), (H, A)):
        k, n = run(S_)
        if k == "W" and n >= 5: ang.append((min(6, n - 3), f"{poss(S_.name)} {n}-game run gets a test", f"{S_.Name} {S_.v('has', 'have')} won {n} straight" + (f", and {O_.name} {O_.v('is', 'are')} the best team {S_.v('it has', 'they have')} faced in that stretch." if O_.m['P'] >= max([T[o]['P'] for _, o, *_ in (log(D, S_.t)[-n:]) if o in T] or [-99]) else ".")))
    if abs(gap) < (.6 if u == "points" else .08) * (3 if sport in ("ncaam", "ncaaf") else 1): ang.append((3, "as even as it gets", f"On {PLACE[sport]}, BFS sees almost nothing between them: {n1(abs(gap), d2)} {u if n1(abs(gap), d2) != n1(1, d2) else u[:-1]}."))
    if gap * (g["p"] - .5) < 0 and not neu: ang.append((3.5, f"the better team is the underdog", f"By BFS Power {dog.name} {dog.v('is', 'are')} the better team, but {fav.name} {fav.v('has', 'have')} the edge once {'the building' if fav is H else 'everything else'} is counted."))
    ang.sort(key=lambda x: -x[0]); lead = ang[0] if ang else None

    B = [{"p": f"**{A.full}** ({A.m['rec']}, {ordn(A.m['rk'])} in BFS Power) {at} **{H.full}** ({H.m['rec']}, {ordn(H.m['rk'])}), {when}" + (f" on {g['tv'].split(',')[0].strip()}" if g.get("tv") else "")
               + (f" ({g['note']})" if g.get("note") else "") + f". BFS makes {fav.name} a **{pc(pf)}** favorite. " + (lead[2] if lead else "")}]
    # the two teams side by side
    def split(L, home): x = [m for _, _, h, nn, m, *_ in L if h == home and not nn]; return f"{sum(m > 0 for m in x)}-{sum(m < 0 for m in x)}"
    def rk(R, S_): return f"{sg(S_.m['off' if R is OR else 'def'], d2)} ({ordn(R[S_.t])})" if S_.t in R else "–"
    rows = [["BFS Power", f"{sg(A.m['P'], d2)} ({ordn(A.m['rk'])})", f"{sg(H.m['P'], d2)} ({ordn(H.m['rk'])})"], ["Offense", rk(OR, A), rk(OR, H)], ["Defense", rk(DR, A), rk(DR, H)],
            [f"Margin a game", sg(A.m["mov"], d2), sg(H.m["mov"], d2)], ["Last 10", A.m.get("l10", "–"), H.m.get("l10", "–")]]
    if not neu and sport != "ncaaf": rows.append(["On the road / at home", split(LA, False) + " road", split(LH, True) + " home"])
    if A.t in SR and H.t in SR: rows.append(["Schedule so far", f"{ordn(SR[A.t])}-hardest", f"{ordn(SR[H.t])}-hardest"])
    B.append({"table": {"cols": ["", A.s, H.s], "rows": rows}})

    # where the number comes from
    B.append({"h": "Where the edge comes from"})
    leader = H if gap >= 0 else A; U = lambda x: f"{n1(abs(x), d2)} {u}"
    t1 = f"On {PLACE[sport]}, BFS would make {leader.name} about {U(gap)} better." if abs(gap) >= .5 * 10 ** (1 - d2) else f"On {PLACE[sport]}, BFS would call this even."
    if neu: t1 += " This one is at a neutral site, so nobody gets a home edge."
    elif h_: t1 += f" {MOTIVE[sport]} is worth about {U(h_) if d2 > 1 or f"{h_:.1f}"[-1] != "0" else f"{h_:.0f} " + (u if round(h_) != 1 else u.rstrip("s"))} to {H.name}, " + (f"which takes it to {U(tot)}." if gap >= .5 * 10 ** (1 - d2) else "and that's the edge." if abs(gap) < .5 * 10 ** (1 - d2) else f"which trims it to {U(tot)}." if tot < 0 else "which is enough to flip it.")
    ko = g.get("out") or {}; koA, koH = ko.get("a") or [], ko.get("h") or []
    lw = ((D.get("model") or {}).get("lines") or {}).get("w") or {}; inline = bool(g.get("ln")) and not (lw.get("a") or lw.get("d"))      # only the betting line counts here, and it knows who is out
    if (koA or koH) and inline: t1 += " Who's out: " + "; ".join(f"{S_.name} without {names(L[:4])}" for S_, L in ((A, koA), (H, koH)) if L) + ". The betting line, where BFS's chance starts, already has that in it."
    elif koA or koH: t1 += " The chance also counts who's newly missing: " + "; ".join(f"{S_.name} without {names(L[:4])}" for S_, L in ((A, koA), (H, koH)) if L) + ". (Players who have been out a while are already reflected in the rating.)"
    why = beyond(D, g, sport, tot, H, A, fav)
    if why: t1 += why
    elif (tot > 0) != (g["p"] > .5) and abs(g["p"] - .5) > .01: t1 += f" With {'injuries and rest' if koA or koH else 'rest'} counted, {fav.name} {fav.v('comes', 'come')} out ahead."
    B.append({"p": t1})
    hist = [(S_, S_.m.get("hist") or []) for S_ in (A, H)]
    if all(len(x) >= 4 for _, x in hist):
        B.append({"chart": {"type": "line", "title": f"BFS Power this season: {A.s} and {H.s}", "y": f"{u} vs average", "series": [{"name": S_.s, "color": "#" + ((S_.m.get("c") if S_ is A or S_.m.get("c") != A.m.get("c") else S_.m.get("c2")) or "888888"), "pts": [[x, v] for x, v in L]} for S_, L in hist],
                            "note": "Each point is the team's BFS Power on that date, using only the games played by then."}})
        ch = [(S_, L[-1][1] - next((v for x, v in reversed(L) if x <= (datetime.date.fromisoformat(L[-1][0]) - datetime.timedelta(days=28)).isoformat()), L[0][1])) for S_, L in hist]
        a, b = sorted(ch, key=lambda x: -x[1]); lim = .8 if u == "points" else .12
        if a[1] >= lim or b[1] <= -lim: B.append({"p": (f"{a[0].Name} {a[0].v('has', 'have')} gained {U(a[1])} over the last four weeks" if a[1] >= lim else f"{a[0].Name} {a[0].v('has', 'have')} held steady over the last four weeks") + (f"; {b[0].name} {b[0].v('has', 'have')} lost {n1(abs(b[1]), d2)}." if b[1] <= -lim else ".") + " BFS Power already includes that, so it isn't a reason to add more."})

    # each side of the ball
    if all(S_.t in R for S_ in (A, H) for R in (OR, DR)):
        B.append({"h": f"When each side {HAVE[sport]}"}); L_ = []
        for o, dd in ((A, H), (H, A)):
            e = o.m["off"] - dd.m["def"]; w = o if e > 0 else dd; near = abs(e) < (.6 if u == "points" else .08) * (2.5 if o.col else 1)
            L_.append(f"**{o.s} offense vs {dd.s} defense:** {ordn(OR[o.t])} in {lg} against {ordn(DR[dd.t])}. " + ("Close to a standoff." if near else
                      f"That's {U(e)} a game in favor of {poss(w.name)} {'offense' if e > 0 else 'defense'}."))
        B += [{"p": x} for x in L_]
        B.append({"chart": {"type": "versus", "title": f"How they compare ({u} a game better than an average team)", "left": A.s, "right": H.s, "lc": "#" + (A.m.get("c") or "888888"), "rc": "#" + (H.m.get("c") or "888888"),
                            "rows": [{"k": lab, "a": A.m[k], "b": H.m[k]} for k, lab in (("P", "BFS Power"), ("off", "Offense"), ("def", "Defense"), ("sos", "Schedule faced")) if A.m.get(k) is not None and H.m.get(k) is not None]}})
    # the mismatch
    path = None
    if BX is not None and four and sport in ("nba", "wnba", "ncaam"):
        FT, R_ = four_table(BX[BX.team.isin(set(T))], four)
        if A.t in R_ and H.t in R_ and min(R_[A.t]["n"], R_[H.t]["n"]) >= 5:
            E = [(e, k, o, dd) for o, dd in ((A, H), (H, A)) for e, k in factor_edges(FT, o.t, dd.t)]
            hot = max(E, key=lambda x: x[0]); cold = min(E, key=lambda x: x[0])
            B.append({"h": "The matchup to watch"})
            B.append({"p": f"Look at **{FF[hot[1]][0]}** when {hot[2].name} {hot[2].v('has', 'have')} the ball. " + factor_line(FT, hot[1], hot[2], hot[3], lg)
                           + " Shooting, turnovers, offensive rebounds and free throws decide most basketball games, and this is the widest gap either offense has in any of the four."})
            if cold[0] < -.6: B.append({"p": f"The hardest thing for either offense: **{FF[cold[1]][0]}** for {cold[2].name}. " + factor_line(FT, cold[1], cold[2], cold[3], lg)})
            mine = [x for x in E if x[2] is dog and x[0] > .2]
            if mine: path = {"eFG%": "out-shoot them", "TOV%": "win the turnover battle", "ORB%": "win the offensive glass", "FT/FGA": "live at the foul line"}[max(mine, key=lambda x: x[0])[1]]
    elif BX is not None and sport == "nhl":
        d, r = hockey_rows(BX); ka, kh = A.m.get("ab"), H.m.get("ab"); ka, kh = (ka if ka in d.index else A.t), (kh if kh in d.index else H.t)
        if ka in d.index and kh in d.index:
            B.append({"h": "Shots and saves"})
            B.append({"table": {"cols": ["", A.s, H.s], "rows": [[lab, f"{f(d.at[ka, k])} ({ordn(r.at[ka, k])})", f"{f(d.at[kh, k])} ({ordn(r.at[kh, k])})"] for k, lab, f in
                      (("sf", "Shots a game", n1), ("sa", "Shots allowed", n1), ("ss", "Share of all shots", lambda x: pc(x, 1)), ("sh", "Shooting %", lambda x: pc(x, 1)), ("sv", "Save %", lambda x: pc(x, 1)))]}})
            S_, me, ot = (A, ka, kh) if d.at[ka, "ss"] >= d.at[kh, "ss"] else (H, kh, ka); O_ = H if S_ is A else A
            txt = f"{S_.Name} control more of the play: they take {pc(d.at[me, 'ss'], 1)} of the shots in their games, against {pc(d.at[ot, 'ss'], 1)} for {O_.name}. "
            if d.at[ot, "sv"] > d.at[me, "sv"] + .004: txt += f"What evens it out is goaltending, where {O_.name} stop {pc(d.at[ot, 'sv'], 1)} to {poss(S_.name)} {pc(d.at[me, 'sv'], 1)}."; path = "get the better goaltending" if O_ is dog else "win the shot count"
            elif d.at[me, "sv"] > d.at[ot, "sv"] + .004: txt += f"They've had the better goaltending too ({pc(d.at[me, 'sv'], 1)} to {pc(d.at[ot, 'sv'], 1)})."
            else: txt += "Goaltending is close to even, so shots are the difference."
            pd_ = {k: 100 * (d.at[k, "sh"] + d.at[k, "sv"]) for k in (me, ot)}; x = max(pd_, key=lambda k: abs(pd_[k] - 100)); X_ = S_ if x == me else O_
            if abs(pd_[x] - 100) >= 1.5: txt += f" One caution: {poss(X_.name)} shooting and save percentages add up to {n1(pd_[x])}. That sum drifts toward 100 over a season, so {'some of their results have been luck' if pd_[x] > 100 else 'they have been a little better than their results'}."
            B.append({"p": txt})

    # people, rest, history
    la, ia = key_players(sport, D, A, F, ADV); lh, ih = key_players(sport, D, H, F, ADV)
    if la or lh:
        B.append({"h": "Who to watch"}); B += [{"p": f"**{S_.s}:** {x}."} for S_, x in ((A, la), (H, lh)) if x]
    inj = [f"**{S_.s}:** " + "; ".join(f"{lab}: {', '.join(L)}" for lab, L in I if L) for S_, I in ((A, ia), (H, ih)) if any(L for _, L in I)]
    if inj: B.append({"p": "Injury report (ESPN): " + ". ".join(inj) + "."})
    ctx = []
    if LA and LH and not big:
        ra, rh = g["t"] - LA[-1][0], g["t"] - LH[-1][0]; b2b = [S_ for S_, x in ((A, ra), (H, rh)) if x < 1.45]
        if len(b2b) == 1: ctx.append(f"{b2b[0].Name} {b2b[0].v('is', 'are')} on the second night of a back-to-back; {(H if b2b[0] is A else A).name} {(H if b2b[0] is A else A).v('has', 'have')} had {'a day' if (rh if b2b[0] is A else ra) < 2.5 else 'at least two days'} off.")
        elif len(b2b) == 2: ctx.append("Both teams played last night.")
    m_ = [x for x in LA if x[1] == H.t]
    if m_:
        w = sum(x[4] > 0 for x in m_); l = sum(x[4] < 0 for x in m_); last = m_[-1]; W_ = A if last[4] > 0 else H
        lt = (T0 + pd.Timedelta(days=float(last[0]))).tz_convert(ET).strftime("%B %-d")
        ctx.append((f"They've met {'once' if len(m_) == 1 else 'twice' if len(m_) == 2 else str(len(m_)) + ' times'} this season; " + (f"{W_.name} won {int(last[5])}-{int(last[6])} on {lt}." if len(m_) == 1 else
                    f"{A.name if w > l else H.name if l > w else 'they'} {'lead' if w != l and not (A if w > l else H).col else 'leads' if w != l else 'have split'}{f' {max(w, l)}-{min(w, l)}' if w != l else ''}, with the last one going to {W_.name}, {int(last[5])}-{int(last[6])} on {lt}.")))
    if ctx: B.append({"p": " ".join(ctx)})

    # the underdog's case, tested on this season's games
    lo, hi = 1 - pf - .05, 1 - pf + .05; X_ = [(min(x[6], 1 - x[6]), (x[4] > x[5]) == (x[6] < .5)) for x in D["games"] if x[6] is not None and x[4] is not None and x[4] != x[5]]
    X_ = [w for p_, w in X_ if lo <= p_ <= hi]
    B.append({"h": "How it could go the other way"})
    pu = f"{100 - int(rnd(100 * pf, 0))}%"          # so the two chances add up to 100 as printed
    x = f"A {pu} chance isn't a small one: it comes in about once every {n1(1 / (1 - pf))} games." if pf < .8 else f"{pu} is a long shot, about one in {n1(1 / (1 - pf), 0)}."
    if len(X_) >= 15: x += f" BFS has rated {len(X_)} underdogs within five points of that this season, and {sum(X_)} of them won ({pc(np.mean(X_))})."
    if path: x += f" For {dog.name}, the likeliest way there is to {path}."
    B.append({"p": x})
    if sport == "nfl" and g.get("spread") is not None and not g.get("line"):
        v = float(g["spread"]); B.append({"p": f"BFS's chance also counts the betting spread ({'even' if not v else f'{H.s if v > 0 else A.s} by {n1(abs(v))}'}), which is why it can differ from what the ratings alone would give."})
    if g.get("line"): B.append({"p": f"The betting line on ESPN: {g['line']}." + (" BFS's chance counts it." if g.get("ln") or sport == "ncaaf" else " BFS's chance doesn't use it.")})
    title = f"{A.s} {at} {H.s}: " + (lead[1] if lead else pick(sid + "t", "what decides it", "the matchup, broken down", "where the edge is"))
    dek = f"BFS has {fav.name} at {pc(pf)}. Where that number comes from, the matchup that matters most, and what {dog.name} {dog.v('needs', 'need')} to go right."
    return story(sid, sport, "preview", title, dek, B, teams=[A.t, H.t], game=g["id"], own=1)
