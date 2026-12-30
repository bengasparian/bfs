"""BFS Stories: articles written from the numbers, with their own charts, for every sport.

Every number in a story is computed here from the same data the rankings use (data/{sport}.json, the open box scores,
data/{sport}_fantasy.json, data/mma.json, data/boxing.json); the words are chosen from those numbers, never invented.
Kinds: power rankings, streak checks (is a hot or cold run real, or luck?), the luck report (point differential vs
record), upsets, game previews, player form (hot and cold), BFS vs the polls (college), fight previews and recaps (UFC),
belt tracker (boxing).
    python -m sports.stories        -> data/stories.json (newest first; older stories kept 45 days), data/stories_head.json (what the lists show)
python -m sports.stories heads  -> only the second one, from the first
"""
import os, sys, re, json, math, datetime
import numpy as np, pandas as pd
from . import sources as S
from .games import T0, ET
from .teams import NHL_ABBR
from . import stories_more as X
from . import stories_preview as PV
from .stories_more import pick

OUT = os.environ.get("BFS_OUT", "data")
NOW = datetime.datetime.now(datetime.timezone.utc)
KEEP_DAYS = 45
PERF_DAY = 15                                       # new big-game stories a day, at most
STREAK = {"nba": 5, "wnba": 5, "nhl": 5, "mlb": 6, "ncaam": 7, "ncaaf": 5, "nfl": 4}
SLUMP = {"nba": 5, "wnba": 5, "nhl": 5, "mlb": 6, "ncaam": 5, "ncaaf": 4, "nfl": 4}
CLOSE = {"nba": 5, "wnba": 5, "nhl": 1, "mlb": 1, "ncaam": 5, "ncaaf": 8, "nfl": 8}
UNIT = {"nba": "points", "wnba": "points", "nhl": "goals", "mlb": "runs", "ncaam": "points", "ncaaf": "points", "nfl": "points"}
LEAGUE = {"nba": "NBA", "wnba": "WNBA", "nhl": "NHL", "mlb": "MLB", "ncaam": "college basketball", "ncaaf": "college football", "nfl": "NFL"}
HEAD = {"nba": "nba", "wnba": "wnba", "nhl": "nhl", "mlb": "mlb", "ncaam": "mens-college-basketball", "ncaaf": "college-football", "nfl": "nfl"}


def rnd(x, n=1):
    """round half away from zero (the page rounds the same way, so stories, tables and charts show the same digits)"""
    k = 10 ** n
    return math.copysign(math.floor(abs(x) * k + 0.5 + 1e-9) / k, x)


def f1(x, n=1):
    if x is None: return "n/a"
    r = rnd(x, n)
    return f"{r:+.{n}f}" if r != 0 else f"{0:.{n}f}"


def pct(x, n=1):
    return f"{rnd(100 * x, n):.{n}f}%"


def day(t):
    return (T0 + pd.Timedelta(days=float(t))).tz_convert(ET)


def nm(D, t, short=True):
    m = D["teams"].get(t) or {}
    return (m.get("s") if short else m.get("n")) or m.get("n") or m.get("ab") or ("a smaller school" if str(t).lstrip("-").isdigit() else str(t))


def full(D, t, sport):
    """a team's full name in a sentence: 'the Boston Celtics', 'the Niagara Purple Eagles', 'Georgia' (no mascot in the data)"""
    m = D["teams"].get(t) or {}; n = m.get("n") or nm(D, t)
    return n if sport == "ncaaf" or (sport == "ncaam" and n == m.get("s")) else "the " + n


def ordinal(n):
    return f"{n}{'th' if 10 <= n % 100 <= 20 else {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th')}"


def bold(n): return "the **" + n[4:] + "**" if n.startswith("the ") else "**" + n + "**"
def cap1(t): return t[:1].upper() + t[1:]


def poss(name):
    return name + ("'" if name.endswith("s") else "'s")


def the(sport):
    return "" if sport in ("ncaam", "ncaaf") else "the "


def by(m, u):
    """'winning by 8.7 points a game' / 'losing by 3.1 goals a game'"""
    return f"{'winning' if m >= 0 else 'losing'} by {abs(m):.1f} {u} a game"


START = {"nba": "tip-off", "wnba": "tip-off", "ncaam": "tip-off", "nhl": "puck drop", "mlb": "first pitch", "nfl": "kickoff", "ncaaf": "kickoff"}


def story(sid, sport, kind, title, dek, blocks, **kw):
    return {"id": sid, "sport": sport, "kind": kind, "at": NOW.isoformat(timespec="minutes"), "title": title, "dek": dek, "blocks": blocks, "v": 2, **kw}


def team_games(D, t):
    """this season's finished games for one team, oldest first: (t, opp, home?, my score, their score, margin, my pre-game win chance)"""
    out = []
    for gid, tt, h, a, hs, as_, p, post, neu in D["games"]:
        if t not in (h, a) or hs is None or as_ is None or post == 2: continue   # 2: left out of the standings (NBA Cup final)
        mine = h == t
        ms, ts = (hs, as_) if mine else (as_, hs)
        out.append({"id": gid, "t": tt, "opp": a if mine else h, "home": mine and not neu, "ms": ms, "ts": ts, "m": ms - ts,
                    "p": (p if mine else 1 - p) if p is not None else None, "post": post})
    return out


# ------------------------------------------------------------------------------------------------ box-score factors
def box(sport, season):
    """per team-game shooting/possession numbers from the open team box scores (NBA, college hoops, NHL)"""
    try:
        if sport in ("nba", "ncaam", "wnba"):
            rel = {"nba": "espn_nba_team_boxscores", "wnba": "espn_wnba_team_boxscores"}.get(sport, "espn_mens_college_basketball_team_boxscores")
            d = S.sdv(rel, f"team_box_{season}", refresh=True)
            if d is None: return None
            d = d[d.season_type.isin([2, 3])] if "season_type" in d else d
            b = pd.DataFrame({"gid": d.game_id.astype("int64").astype(str), "team": d.team_id.astype("int64").astype(str),
                              "fgm": d.field_goals_made, "fga": d.field_goals_attempted, "tpm": d.three_point_field_goals_made,
                              "tpa": d.three_point_field_goals_attempted, "ftm": d.free_throws_made, "fta": d.free_throws_attempted,
                              "orb": d.offensive_rebounds, "drb": d.defensive_rebounds, "tov": d.get("total_turnovers", d.get("turnovers"))})
            for c in ("fgm", "fga", "tpm", "tpa", "ftm", "fta", "orb", "drb", "tov"): b[c] = pd.to_numeric(b[c], errors="coerce")
            o = b.rename(columns={c: "o_" + c for c in b.columns if c not in ("gid",)})
            b = b.merge(o, on="gid"); b = b[b.team != b.o_team]
            return b
        if sport == "nhl":
            d = S.sdv("nhl_team_boxscores", f"team_box_{season}", refresh=True)
            if d is None: return None
            d = d[d.game_id.astype(str).str[4:6].isin(["02", "03"])]
            b = pd.DataFrame({"gid": d.game_id.astype(str), "team": d.team_abbrev.map(NHL_ABBR), "g": d.goals, "sog": d.shots_on_goal,
                              "sv": d.saves, "ga": d.goals_against, "date": d.game_date})
            o = b.rename(columns={c: "o_" + c for c in b.columns if c not in ("gid", "date")})
            b = b.merge(o.drop(columns=["date"], errors="ignore"), on="gid"); b = b[b.team != b.o_team]
            return b
    except Exception as e:
        S.STATS["fail"].append(f"box {sport}: {e}")
    return None


def four(b):
    """Dean Oliver's four factors from summed box numbers (and the opponent's three-point percentage)"""
    s = b.sum(numeric_only=True)
    poss_t = s.fga + 0.44 * s.fta + s.tov
    return {"eFG%": (s.fgm + 0.5 * s.tpm) / s.fga, "TOV%": s.tov / poss_t, "ORB%": s.orb / (s.orb + s.o_drb), "FT/FGA": s.ftm / s.fga,
            "Opp eFG%": (s.o_fgm + 0.5 * s.o_tpm) / s.o_fga, "Opp 3P%": s.o_tpm / s.o_tpa if s.o_tpa else float("nan"), "3P%": s.tpm / s.tpa if s.tpa else float("nan")}


def pdo(b):
    s = b.sum(numeric_only=True)
    # goals on shots = shots minus the other goalie's saves (shootout goals left out), so the league adds up to exactly 100
    sh = (s.sog - s.o_sv) / s.sog if s.sog else float("nan"); sv = s.sv / s.o_sog if s.o_sog else float("nan")
    return {"SH%": sh, "SV%": sv, "PDO": 100 * (sh + sv), "Shot share": s.sog / (s.sog + s.o_sog)}


# ------------------------------------------------------------------------------------------------ team-sport stories
def power_story(sport, D):
    order = D["order"]; T = D["teams"]
    if len(order) < 8: return None
    n = 25 if sport in ("ncaam", "ncaaf") else 10
    top = order[:n]
    moves = [(t, T[t]["rk7"] - T[t]["rk"]) for t in order[: max(n * 2, 30)] if T[t].get("rk7")]
    riser = max(moves, key=lambda x: x[1]) if moves else None
    faller = min(moves, key=lambda x: x[1]) if moves else None
    wk = datetime.datetime.now(ET).isocalendar()
    from .stories_soccer import season_over, last_day
    over = season_over(D, 5); sid = f"{sport}-power-{D['season']}-" + ("final" if over else f"w{wk[1]}")
    t1 = top[0]; m1 = T[t1]
    u = D["unit"]
    lead = T[top[0]]["P"] - T[top[1]]["P"]
    stay = m1.get("rk7") == 1
    sing = sport in ("ncaam", "ncaaf"); v = lambda one, many: one if sing else many
    lab = {"ncaam": "College basketball", "ncaaf": "College football"}.get(sport, D["label"])
    first = f"{nm(D, t1)} " + (pick(sid + "t", v("stays on top", "stay on top"), v("holds No. 1", "hold No. 1"), v("keeps the top spot", "keep the top spot")) if stay else
             pick(sid + "t", v("takes over No. 1", "take over No. 1"), v("climbs to No. 1", "climb to No. 1")) if m1.get("rk7") else v("starts at No. 1", "start at No. 1"))
    up_ = riser if riser and riser[1] >= (6 if sing else 3) and riser[0] != t1 else None; dn_ = faller if faller and faller[1] <= -(6 if sing else 3) and faller[0] != t1 else None
    second = f"{nm(D, up_[0])} {v('jumps', 'jump')} {up_[1]} spots" if up_ and (not dn_ or up_[1] >= -dn_[1]) else f"{nm(D, dn_[0])} {v('falls', 'fall')} {-dn_[1]}" if dn_ else ""
    title = f"{lab} Power Rankings: {first}" + (f", {second}" if second else "")
    if over: title = f"{lab} Power Rankings: {nm(D, t1)} {v('finishes', 'finish')} {D['slabel']} at No. 1"; riser = faller = None
    thin = lead < (.5 if u == "points" else .1); d2 = 1 if u == "points" else 2
    blocks = [{"p": f"{the(sport).capitalize()}**{nm(D, t1, False)}** ({m1['rec']}) {v('finishes', 'finish') if over else v('is', 'are')} {'the season at ' if over else ''}No. 1 at **{f1(m1['P'], d2)}**: that many {u} better than an average {LEAGUE[sport]} team on a neutral {'court' if sport in ('nba', 'wnba', 'ncaam') else 'sheet of ice' if sport == 'nhl' else 'field'}. "
                    + (f"It's close, though. {the(sport).capitalize()}**{nm(D, top[1], False)}** ({T[top[1]]['rec']}) {v('is', 'are')} only {lead:.{d2}f} behind{'' if over else ', so one good week could change the order'}." if thin else
                       f"{the(sport).capitalize()}**{nm(D, top[1], False)}** ({T[top[1]]['rec']}) {v('is', 'are')} next, {lead:.{d2}f} back." )
                    + (f" {the(sport).capitalize()}{nm(D, top[2])} {v('is', 'are')} third at {f1(T[top[2]]['P'], d2)}." if len(top) > 2 else "")}]
    # chart: the season so far for the top five and the week's biggest mover
    show = list(dict.fromkeys(top[:5] + ([riser[0]] if riser and riser[1] > 0 else []) + ([faller[0]] if faller and faller[1] < 0 else [])))
    series = [{"name": nm(D, t), "color": "#" + (T[t].get("c") or "888888"), "pts": [[d, v] for d, v in T[t].get("hist", [])]} for t in show]
    if all(len(s["pts"]) >= 2 for s in series):
        blocks.append({"chart": {"type": "line", "title": f"BFS Power through the {D['slabel']} season", "y": f"{u} vs average", "series": series,
                                 "note": "Each point is the team's BFS Power on that date, using only the games played by then."}})
    # heatmap: the top teams' Power week by week (green above average, red below), so a climb or a slide is visible at a glance
    dates = sorted({d for t in top for d, _ in T[t].get("hist", [])})[-8:]
    if len(dates) >= 4:
        hv = {t: dict(T[t].get("hist", [])) for t in top}
        blocks.append({"chart": {"type": "heat", "title": f"The top {len(top)}, week by week (BFS Power)", "sign": True, "d": 1, "mid": 0,
                                 "rows": [nm(D, t) for t in top], "cols": [datetime.date.fromisoformat(d).strftime("%b %-d") for d in dates],
                                 "v": [[(round(float(hv[t][d]), 1) if d in hv[t] else None) for d in dates] for t in top],
                                 "note": f"{u.capitalize()} better (green) or worse (red) than an average team on each date."}})
    # quadrant: every team's offense and defense
    pts_ = [{"x": round(float(T[t]["off"]), 2), "y": round(float(T[t]["def"]), 2), "label": nm(D, t), "hi": t in top[:5]}
            for t in order if T[t].get("off") is not None and T[t].get("def") is not None]
    if len(pts_) >= 8 and sport not in ("ncaam", "ncaaf"):
        blocks.append({"chart": {"type": "scatter", "title": "Offense vs defense: every team", "x": f"offense ({u} vs average)", "y": f"defense ({u} vs average)",
                                 "pts": pts_, "quad": ["Good at both ends", "Defense first", "Struggling at both", "Offense first"], "xs": "offense", "ys": "defense",
                                 "note": "Top right is good at both ends. Each side is measured on its own from points scored and allowed, so the two won't add up exactly to BFS Power; positive is better on each axis."}})
    rows = []
    for t in top:
        m = T[t]; ch = (m["rk7"] - m["rk"]) if m.get("rk7") else None
        rows.append([m["rk"], ("▲" + str(ch)) if ch and ch > 0 else ("▼" + str(-ch)) if ch and ch < 0 else "–", nm(D, t, False), m["rec"], f1(m["P"]),
                     f1(m.get("off")), f1(m.get("def"))])
    blocks.append({"table": {"cols": ["Rank", "Week", "Team", "Record", "Power", "Offense", "Defense"], "rows": rows, "teams": top}})
    for label, mv in (("Biggest riser", riser), ("Biggest drop", faller)):
        if not mv or mv[1] == 0: continue
        t = mv[0]; m = T[t]; G = team_games(D, t)
        last = [g for g in G if g["t"] >= D["asof"] - 7]
        if not last: continue
        w = sum(g["m"] > 0 for g in last); l = sum(g["m"] < 0 for g in last)
        mg = np.mean([g["m"] for g in last]); sos = np.mean([T.get(g["opp"], {}).get("P", 0.0) for g in last])
        exp = sum(g["p"] for g in last if g["p"] is not None)
        sc = "; ".join(f"{'beat' if g['m'] > 0 else 'lost to' if g['m'] < 0 else 'tied'} {the(sport) if g['opp'] in T else ''}{nm(D, g['opp']) if g['opp'] in T else 'a smaller school'} {int(max(g['ms'], g['ts']))}-{int(min(g['ms'], g['ts']))}" for g in last[-4:])
        one = len(last) == 1; did = f"This week they {sc}" if one else f"They went {w}-{l} this week, {by(mg, u)}: {sc}"
        had = (f"BFS had given them a {100 * exp:.0f}% chance. " if exp else "") if one else f"BFS expected {exp:.1f} win{'' if f'{exp:.1f}' == '1.0' else 's'} from those games. "
        blocks.append({"p": f"**{label}: {nm(D, t, False)}** ({ordinal(m['rk7'])} to {ordinal(m['rk'])}). {did}. {had}"
                            + (f"{'That is a better team than average, which makes the result' if one else 'Their opponents were better than average, which makes the week'} count for more." if sos > 0 and mv[1] > 0 else
                               f"{'That is a below-average team' if one else 'Their opponents were below average'}, which is why it cost them so much." if sos < 0 and mv[1] < 0 else "")})
    ph = X.phase(sport, D)
    if over: pass
    elif ph < 0.15:
        blocks.insert(1, {"p": pick(sid + "e", "A word on timing: it is early. With only a handful of games played, BFS still leans on last season (it carries part of each team's old rating over), and every result moves the numbers a lot.",
                                    "Early-season caution: a few games is a small sample, so BFS blends in last season and the ratings will move quickly as results come in.")})
    elif ph > 0.75:
        blocks.append({"p": pick(sid + "z", "This late in the season the ratings rest on a big sample, so moves now mean more than they did in the first weeks.", "With most of the season played, these numbers are about as settled as they get.")})
    acc = D.get("acc", {}).get("all", {})
    if acc.get("n"):
        blocks.append({"p": f"BFS has picked {acc['right']} of {acc['n']} {LEAGUE[sport]} games right this season ({acc['pct']}%), going back over "
                            f"the season with today's formula and, for each game, only the results from before it"
                            + (" and the betting line." if sport in ("nfl", "ncaaf") else ".")})
    return story(sid, sport, "power", title, f"The season is over. The final top {len(top)} by BFS Power." if over else f"The top {len(top)} by BFS Power, who moved this week, and what moved them.",
                 blocks, team=t1, teams=top[:5], **({"since": last_day(D)} if over else {}))


def done(sport, D, t):
    """has t played its last game of the season? (a lost playoff game or a bowl with nothing after it; no playoffs for it at all). A team waiting to hear
    who it plays next can count as done for a few days: it only means no streak piece about it until its next game is on the schedule."""
    if any(t in (g["h"], g["a"]) for g in D.get("next") or []) or any(t in g[1:3] for g in D.get("rest") or []): return False
    G = [g for g in D["games"] if t in g[2:4]]
    if not G: return False
    g = max(G, key=lambda g: g[1]); us, them = (g[4], g[5]) if g[2] == t else (g[5], g[4])
    if g[7] == 1: return us < them or sport == "ncaaf"
    return any(x[7] == 1 for x in D["games"]) or (sport == "nfl" and bool(D.get("next")) and len(G) >= 17)


def streak_story(sport, D, BX, t, hot):
    T = D["teams"]; m = T[t]; G = [g for g in team_games(D, t) if not (sport == "nfl" and g["post"] and False)]
    if not G: return None
    k = 0
    while k < len(G) and ((G[-1 - k]["m"] > 0) if hot else (G[-1 - k]["m"] < 0)): k += 1
    if k < (STREAK if hot else SLUMP)[sport] or done(sport, D, t): return None
    run = G[-k:]; before = G[:-k]; u = UNIT[sport]
    mg = np.mean([g["m"] for g in run]); mg0 = np.mean([g["m"] for g in before]) if before else None
    opp = np.mean([T.get(g["opp"], {}).get("P", 0.0) for g in run])
    ps = [g["p"] for g in run if g["p"] is not None]
    exp = sum(ps) if hot else sum(1 - p for p in ps)
    chance = float(np.prod(ps if hot else [1 - p for p in ps])) if ps else None
    close = sum(abs(g["m"]) <= CLOSE[sport] for g in run)
    home = sum(g["home"] for g in run)
    sid0 = f"{sport}-{'streak' if hot else 'skid'}-{t}-{day(run[0]['t']).strftime('%Y%m%d')}"
    title = (pick(sid0 + "t", f"Is {poss(full(D, t, sport))} {k}-game win streak real?", f"{k} straight for {full(D, t, sport)}: real, or a mirage?", f"{cap1(the(sport) + nm(D, t))} {'have' if the(sport) else 'has'} won {k} in a row. Should you buy it?")
             if hot else pick(sid0 + "t", f"What is behind {poss(full(D, t, sport))} {k}-game skid?", f"{cap1(the(sport) + nm(D, t))} {'have' if the(sport) else 'has'} lost {k} straight. How worried should {'they' if the(sport) else 'it'} be?", f"{k} losses in a row for {full(D, t, sport)}: bad luck or a bad team?"))
    blocks = [{"p": f"{cap1(bold(full(D, t, sport)))} ({m['rec']}) {'has' if full(D, t, sport)[:4] != 'the ' else 'have'} {'won' if hot else 'lost'} {k} straight. During the run they "
                    f"{'outscored opponents' if mg > 0 else 'were outscored'} by **{abs(mg):.1f} {u} a game**"
                    + (f" (before it: {mg0:+.1f})" if mg0 is not None else "") + f", {'none' if not home else 'all' if home == k else home} of the {k} games {'was' if home in (0, 1) else 'were'} at home, and the opponents averaged "
                    f"**{f1(opp)}** in BFS Power" + (" (about average)." if abs(opp) < EVEN.get(sport, .5) else " (better than average)." if opp > 0 else " (worse than average).")}]
    if ps:
        blocks.append({"p": f"Before each game BFS gave its own win chance. Added up, it expected **{exp:.1f} {'wins' if hot else 'losses'}** in these {k} games. "
                            f"The chance of {'winning' if hot else 'losing'} all {k}, from those numbers, was **{pct(chance, 1 if chance >= .01 else 2)}**. "
                            + (f"{close} of the {k} {'was' if close == 1 else 'were'} decided by {close_by(sport, u)}: close games swing on bounces, "
                               f"so they say less about a team than blowouts do." if close else
                               f"Not one was close ({close_by(sport, u)}), so it wasn't decided by a bounce here or there.")})
    # chart: every game's margin this season, the streak highlighted
    blocks.append({"chart": {"type": "bars", "title": f"{nm(D, t)}: margin in every game this season", "y": f"{u} (won by +, lost by −)",
                             "bars": [{"x": day(g["t"]).strftime("%b %-d"), "v": g["m"], "hi": i >= len(G) - k, "tip": f"{'vs' if g['home'] else 'at'} {nm(D, g['opp'])} {int(g['ms'])}-{int(g['ts'])}"} for i, g in enumerate(G)],
                             "note": f"Highlighted: the {k}-game {'streak' if hot else 'skid'}."}})
    # the spread of their games before and during the run (a run of narrow wins looks very different from a run of blowouts)
    if len(before) >= 4 and k >= 3:
        blocks.append({"chart": {"type": "box", "title": f"{nm(D, t)}: game margins before and during the {'streak' if hot else 'skid'}", "sign": True, "zero": True,
                                 "rows": [{"k": f"Before ({len(before)})", "vals": [round(float(g["m"]), 1) for g in before]},
                                          {"k": f"During ({k})", "vals": [round(float(g["m"]), 1) for g in run], "hi": True}],
                                 "note": f"Each dot is one game ({u}, won by + and lost by −). The box holds the middle half of the games, the line inside it is the median, the whiskers reach the 10th and 90th percentile."}})
    # wins against what BFS expected, game by game: the gap is the season's luck (or the team outplaying its rating)
    gp = [g for g in G if g["p"] is not None]
    if len(gp) >= 8:
        cw = ce = 0.0; act = []; expd = []
        for g in gp:
            cw += 1.0 if g["m"] > 0 else 0.5 if g["m"] == 0 else 0.0; ce += g["p"]
            d_ = day(g["t"]).strftime("%Y-%m-%d"); act.append([d_, round(cw, 2)]); expd.append([d_, round(ce, 2)])
        blocks.append({"chart": {"type": "line", "title": f"{nm(D, t)}: wins vs the wins BFS expected, game by game", "y": "wins this season", "plain": True, "d": 1,
                                 "series": [{"name": "Actual", "color": "#" + (m.get("c") or "22c55e"), "pts": act}, {"name": "Expected", "color": "#9aa4b2", "pts": expd}],
                                 "note": "Expected adds up BFS's pregame win chance for each game (a 70% favorite adds 0.7). When the actual line pulls away, the team is winning more (or less) than its play before each game suggested."}})
        blocks.append({"p": f"Over the season {'it has' if sport == 'ncaaf' else 'they have'} **{cw:g}** win{'' if cw == 1 else 's'} where BFS's pregame numbers added up to **{ce:.1f}**, "
                            + (f"so {'it is' if sport == 'ncaaf' else 'they are'} about where {'it' if sport == 'ncaaf' else 'they'} should be." if abs(cw - ce) < 1.5 else f"so {'it is' if sport == 'ncaaf' else 'they are'} running {abs(cw - ce):.1f} wins {'ahead of' if cw > ce else 'behind'} expectations.")})
    verdict = None
    if BX is not None and sport in ("nba", "ncaam", "wnba"):
        mine = BX[BX.team == str(t)]
        ids_run = {str(g["id"]) for g in run}; ids_bef = {str(g["id"]) for g in before}
        a, b_ = mine[mine.gid.isin(ids_run)], mine[mine.gid.isin(ids_bef)]
        if len(a) >= max(3, k - 2) and len(b_) >= 3:
            fa, fb = four(a), four(b_); lg = four(BX)
            rows = [[k_, pct(fb[k_]), pct(fa[k_]), pct(lg[k_])] for k_ in ("eFG%", "TOV%", "ORB%", "FT/FGA", "Opp eFG%", "Opp 3P%")]
            blocks.append({"chart": {"type": "dumbbell", "title": "Dean Oliver's four factors: before vs during the run", "unit": "%",
                                     "rows": [{"k": r_[0], "a": round(100 * fb[r_[0]], 1), "b": round(100 * fa[r_[0]], 1), "lg": round(100 * lg[r_[0]], 1),
                                               "good": "low" if r_[0] in ("TOV%", "Opp eFG%", "Opp 3P%") else "high"} for r_ in rows],
                                     "legend": ["Before", "During", "League"],
                                     "note": f"Box scores through {len(a)} of the {k} games. eFG% counts a three as 1.5 makes; TOV% is turnovers per possession; ORB% is the share of their own misses they rebound; FT/FGA is free throws made per shot."}})
            dshoot = fa["eFG%"] - fb["eFG%"]; ddef = fa["Opp eFG%"] - fb["Opp eFG%"]
            parts = []
            if abs(dshoot) >= .02: parts.append(f"their own shooting {'jumped' if dshoot > 0 else 'fell'} from {pct(fb['eFG%'])} to {pct(fa['eFG%'])} eFG%")
            if abs(ddef) >= .02: parts.append(f"opponents' eFG% {'dropped' if ddef < 0 else 'rose'} from {pct(fb['Opp eFG%'])} to {pct(fa['Opp eFG%'])}")
            if abs(fa["TOV%"] - fb["TOV%"]) >= .015: parts.append(f"turnovers {'fell' if fa['TOV%'] < fb['TOV%'] else 'rose'} to {pct(fa['TOV%'])} of possessions")
            # how many points a game the opponents' three-point luck was worth: (league 3P% - their 3P%) x their attempts x 3
            o3pa = float(a.o_tpa.sum()) / len(a)
            lp = (lg["Opp 3P%"] - fa["Opp 3P%"]) * o3pa * 3 * (1 if hot else -1)     # + = it helped this run
            share = lp / max(abs(mg), 1e-9)
            txt = ("What changed: " + "; ".join(parts) + ". ") if parts else "Their four factors barely moved, so the record changed more than the play did. "
            txt += (f"Opponents shot {pct(fa['Opp 3P%'])} from three during the run (league average {pct(lg['Opp 3P%'])}) on {o3pa:.0f} attempts a game. "
                    f"Opponents' three-point shooting jumps around from game to game and drifts back toward average, and here it was worth about "
                    f"**{abs(lp):.1f} points a game** {'in their favor' if (lp > 0) == hot else 'against them'}"
                    + (f", {'most' if share >= .6 else 'a real part' if share >= .25 else 'only a small part'} of their {abs(mg):.1f}-point {'margin' if hot else 'deficit'}." if lp > 0 else "."))
            blocks.append({"p": txt})
            verdict = "luck" if share >= .6 else "mixed" if share >= .25 else "real" if (mg if hot else -mg) >= 5 else "mixed"
    elif BX is not None and sport == "nhl":
        mine = BX[BX.team == str(t)]
        ids_run = {g["id"] for g in run}; ids_bef = {g["id"] for g in before}
        # NHL ids differ between files: match by opponent and date
        def pick_g(gs):
            keys = {(g["opp"], day(g["t"]).strftime("%Y-%m-%d")) for g in gs}
            return mine[[(o, str(d)[:10]) in keys for o, d in zip(mine.o_team, mine.date)]]
        a, b_ = pick_g(run), pick_g(before)
        if len(a) >= max(3, k - 2) and len(b_) >= 3:
            fa, fb = pdo(a), pdo(b_); lg = pdo(BX)
            blocks.append({"chart": {"type": "dumbbell", "title": "Shooting, goaltending and shots: before vs during", "unit": "",
                                     "rows": [{"k": "Shooting %", "a": round(100 * fb["SH%"], 1), "b": round(100 * fa["SH%"], 1), "lg": round(100 * lg["SH%"], 1), "good": "high"},
                                              {"k": "Save %", "a": round(100 * fb["SV%"], 1), "b": round(100 * fa["SV%"], 1), "lg": round(100 * lg["SV%"], 1), "good": "high"},
                                              {"k": "PDO", "a": round(fb["PDO"], 1), "b": round(fa["PDO"], 1), "lg": 100.0, "good": "high"},
                                              {"k": "Shot share %", "a": round(100 * fb["Shot share"], 1), "b": round(100 * fa["Shot share"], 1), "lg": 50.0, "good": "high"}],
                                     "legend": ["Before", "During", "League"],
                                     "note": f"All situations, from box scores for {len(a)} of the {k} games. PDO = shooting % + save %; over a full season nearly every team ends close to 100."}})
            bounce = fa["PDO"] >= 103 if hot else fa["PDO"] <= 97          # shooting % + save % far from 100: mostly luck
            process = fa["Shot share"] >= .5 if hot else fa["Shot share"] < .5   # out-shooting (or being out-shot): mostly real
            txt = (f"During the run they shot {pct(fa['SH%'])} and their goalies stopped {pct(fa['SV%'])}: a PDO of **{fa['PDO']:.1f}**. "
                   f"They took **{pct(fa['Shot share'])}** of the shots (before the run: {pct(fb['Shot share'])}). ")
            if bounce and not process: txt += (f"A PDO that far from 100 rarely lasts, and the shot share says they were not really {'controlling' if hot else 'losing'} games, "
                                               f"so expect this to {'cool off' if hot else 'turn around'}.")
            elif bounce and process: txt += (f"So it's some of each: the PDO is far from 100 and will probably drift back, but they also {'out-shot' if hot else 'were out-shot by'} "
                                             f"their opponents, which is the part that tends to last.")
            elif process: txt += ("Out-shooting opponents is the part of winning that carries over best, and the PDO isn't extreme, so there's something under this run." if hot else
                                  "They're getting out-shot, so this isn't mainly about bounces.")
            else: txt += ("The shots were not in their favor, so the results came from finishing and goaltending, which are harder to keep up." if hot else
                          "They held their own on shots, so the results should improve as the bounces even out.")
            blocks.append({"p": txt})
            verdict = "luck" if bounce and not process else "real" if process and not bounce else "mixed"
    if verdict is None and ps:
        verdict = "real" if ((mg if hot else -mg) >= (8 if sport in ("nba", "ncaam", "wnba") else 1.5 if sport == "nhl" else 2 if sport == "mlb" else 10)) and close <= k // 2 else "mixed"
    sched = ("against an above-average schedule" if opp >= EVEN.get(sport, .5) else "against a below-average schedule, so the matchups helped" if opp <= -EVEN.get(sport, .5) else "against a roughly average schedule") if hot else \
            ("against an above-average schedule, which explains part of it" if opp >= EVEN.get(sport, .5) else "against a below-average schedule, which makes it worse" if opp <= -EVEN.get(sport, .5) else "against a roughly average schedule")
    rk_txt = f"BFS Power has them {ordinal(m['rk'])} ({f1(m['P'])}), and their win chances from here use that number, not the {'streak' if hot else 'skid'}."
    head = {"real": "mostly real" if hot else "a real problem", "luck": "a lot of luck" if hot else "a lot of bad luck", "mixed": "part real, part bounces"}[verdict or "mixed"]
    v_txt = f"**Verdict: {head}.** They were {by(mg, u)} {sched}. {rk_txt}"
    blocks.append({"p": v_txt})
    sid = f"{sport}-{'streak' if hot else 'skid'}-{t}-{day(run[0]['t']).strftime('%Y%m%d')}"
    return story(sid, sport, "streak" if hot else "skid", title,
                 f"{k} straight {'wins' if hot else 'losses'}: what the margins, the schedule and the box scores say.", blocks, team=t)


def luck_story(sport, D):
    T = D["teams"]; ts = [t for t in D["order"] if T[t].get("gp", 0) >= {"nfl": 4, "ncaaf": 5, "ncaam": 6}.get(sport, 10)]
    if len(ts) < 8: return None
    x = np.array([T[t]["mov"] for t in ts]); y = np.array([(T[t]["w"] + T[t].get("t", 0) / 2) / T[t]["gp"] for t in ts])
    r = float(np.corrcoef(x, y)[0, 1]); b1, b0 = np.polyfit(x, y, 1)
    resid = {t: (T[t]["w"] + T[t].get("t", 0) / 2) - min(1.0, max(0.0, b0 + b1 * T[t]["mov"])) * T[t]["gp"] for t in ts}      # the line can't expect less than no wins or more than all of them
    lucky = sorted(ts, key=lambda t: -resid[t])[:3]; unlucky = sorted(ts, key=lambda t: resid[t])[:3]
    u = UNIT[sport]
    wk = datetime.datetime.now(ET).isocalendar()[1]
    pts = [{"x": round(float(T[t]["mov"]), 2), "y": round(float(y_), 3), "label": T[t].get("ab") or nm(D, t), "hi": t in lucky + unlucky, "id": t, "w": round(float(resid[t]), 1)} for t, y_ in zip(ts, y)]
    blocks = [{"p": f"A team's scoring margin is the best simple sign of how good it is; its win-loss record adds luck from close games. Across "
                    f"{len(ts)} {LEAGUE[sport]} teams this season, margin per game and winning percentage have a correlation of **r = {r:.2f}** "
                    f"(1.00 would be a perfect straight line), so margin explains **{100 * r * r:.0f}%** of the differences in records. "
                    f"Each extra {u[:-1] if u.endswith('s') else u} of margin per game is worth about **{100 * b1:.1f} percentage points** of winning percentage."},
              {"chart": {"type": "scatter", "title": f"Margin per game vs winning percentage, {D['slabel']}", "x": f"{u} per game", "y": "win %", "ypct": True,
                         "pts": pts, "fit": [round(float(b0), 4), round(float(b1), 4)], "r": round(r, 3),
                         "note": "Above the line: more wins than the margin explains (good luck, or clutch). Below: fewer."}}]
    def line(t):
        m = T[t]; return f"**{nm(D, t, False)}** ({m['rec']}, {f1(m['mov'])} a game): {resid[t]:+.1f} wins vs their margin"
    def close_rec(t):
        c = [g["m"] for g in team_games(D, t) if g["m"] and abs(g["m"]) <= CLOSE[sport]]; return sum(m > 0 for m in c), sum(m < 0 for m in c)
    def why(t):
        w_, l_ = close_rec(t)
        if w_ + l_ < 3: return ""
        return f" {the(sport).capitalize()}{nm(D, t)} {'is' if sport in ('ncaam', 'ncaaf') else 'are'} {w_}-{l_} in games decided by {close_by(sport, u)}" + (
            ", which is where most of it comes from." if (w_ - l_) * resid[t] > 0 and abs(w_ - l_) >= abs(resid[t]) else ", so close games alone don't explain it; a few lopsided results are bending the margin." )
    blocks.append({"p": "Luckiest so far: " + "; ".join(line(t) for t in lucky) + "." + why(lucky[0])})
    blocks.append({"p": "Unluckiest so far: " + "; ".join(line(t) for t in unlucky) + "." + why(unlucky[0])})
    nx_ = [(t, T[t]["rk"]) for t in (lucky[0], unlucky[0])]
    blocks.append({"p": f"Close-game luck doesn't carry forward much, so BFS ranks teams on margin and opponents. By that measure {the(sport)}{nm(D, lucky[0])} {'is' if sport in ('ncaam', 'ncaaf') else 'are'} {ordinal(nx_[0][1])} and {the(sport)}{nm(D, unlucky[0])} {ordinal(nx_[1][1])}, "
                        f"whatever the standings say."})
    return story(f"{sport}-luck-{D['season']}-w{wk}", sport, "luck", f"{LEAGUE[sport].capitalize() if sport in ('ncaam', 'ncaaf') else D['label']} luck report: {nm(D, lucky[0])} {'has' if sport in ('ncaam', 'ncaaf') else 'have'} had the most, {nm(D, unlucky[0])} the least",
                 "Which records are ahead of the play behind them, which are behind it, and how much of that is close games.", blocks, teams=lucky + unlucky)


def missing(PB, gid, t):
    """the regulars who sat out one basketball game: 24 minutes a night, in at least half of the team's games before it, the best scorers first [(name, points a game)]"""
    if PB is None or not len(PB): return []
    x = PB[PB.team_id.astype("Int64").astype(str) == str(t)]; g = x[x.game_id.astype("int64").astype(str) == str(gid)]
    if not len(g): return []                                   # the box score isn't there yet
    mp = pd.to_numeric(x.minutes, errors="coerce").fillna(0); x = x.assign(mp=mp, pts=pd.to_numeric(x.points, errors="coerce")); g = x.loc[g.index]
    was = x[(x.game_date.astype(str) < str(g.game_date.iloc[0])) & (x.mp > 0)]; n = was.game_id.nunique()
    if n < 8 or not (g.mp > 0).any(): return []
    q = was.groupby("athlete_id").agg(n=("athlete_display_name", "last"), k=("game_id", "nunique"), mp=("mp", "mean"), pts=("pts", "mean"))
    q = q[(q.mp >= 24) & (q.k >= n / 2) & ~q.index.isin(g[g.mp > 0].athlete_id)].sort_values("pts", ascending=False)
    # a player traded away isn't missing: his latest game, up to that day, has to be for this team
    y = PB[PB.athlete_id.isin(q.index) & (PB.game_date.astype(str) <= str(g.game_date.iloc[0])) & (pd.to_numeric(PB.minutes, errors="coerce") > 0)].sort_values("game_date").groupby("athlete_id").team_id.last()
    return [(z.n, float(z.pts)) for z in q.itertuples() if str(int(y.get(z.Index, -1))) == str(t)]


def without_line(sport, D, gid, w, l, PB):
    """who the two teams played without, for an upset: often the whole story"""
    A, Z = missing(PB, gid, w), missing(PB, gid, l)
    say = lambda L: _join_names([f"**{n}** ({p:.1f} points a game)" for n, p in L[:3]])
    t = f"They did it without {say(A)}. " if A else ""
    if Z: t += f"{cap1(the(sport) + nm(D, l))} {'was' if sport == 'ncaam' else 'were'} {'also ' if A else ''}missing {say(Z)}."
    return t.strip()


def _join_names(L): return L[0] if len(L) == 1 else " and ".join(L) if len(L) == 2 else ", ".join(L[:-1]) + " and " + L[-1]


def upset_story(sport, D, BX=None):
    T = D["teams"]; recent = [g for g in D["games"] if g[1] >= D["asof"] - 3 and g[6] is not None and g[4] is not None and g[4] != g[5]]
    if not recent: return None
    def winp(g): return g[6] if g[4] > g[5] else 1 - g[6]
    g = min(recent, key=winp)
    pw = winp(g)
    if pw > .3: return None
    gid, tt, h, a, hs, as_, p, post, neu = g
    w, l = (h, a) if hs > as_ else (a, h); sw, sl = max(hs, as_), min(hs, as_)
    th = the(sport)
    blocks = [{"p": f"Before {START[sport]}, BFS gave {bold(full(D, w, sport))} a **{pct(pw, 0)}** chance against {bold(full(D, l, sport))}. {'It' if sport == 'ncaaf' else 'They'} won {int(sw)}-{int(sl)}."
                    + (f" {cap1(th + nm(D, l))} {'is' if sport in ('ncaam', 'ncaaf') else 'are'} {ordinal(T[l]['rk'])} in BFS Power, {th}{nm(D, w)} {ordinal(T[w]['rk'])}." if l in T and w in T else "")},
              {"chart": {"type": "odds", "title": "BFS win chances before the game", "rows": [{"k": nm(D, w), "v": round(pw, 3), "c": "#" + (T.get(w, {}).get("c") or "888888")},
                                                                                             {"k": nm(D, l), "v": round(1 - pw, 3), "c": "#" + (T.get(l, {}).get("c") or "888888")}]}},
              ]
    if sport in ("nba", "wnba", "ncaam"):
        from .deep_bb import PLAYERBOX
        out_ = without_line(sport, D, gid, w, l, S.sdv(PLAYERBOX[sport], f"player_box_{D['season']}", refresh=True))
        if out_: blocks.insert(1, {"p": out_})
    if w in T and l in T and T[w]["rk"] < T[l]["rk"]:      # the better-ranked team was the underdog: say why
        M_ = D["model"]; base = X.winp(M_, T[h]["P"], T[a]["P"], neu); base = base if w == h else 1 - base; adj = (w == a and not neu)
        t_ = f"Why was the higher-ranked team the underdog? By today's ratings alone it would have had about a {pct(base, 0)} chance" + (f" on the road" if adj else "") + ". "
        if base - pw >= .05: t_ += "The rest came from what BFS knew that day: who was hurt or sitting out, how rested each team was" + (", who was starting on the mound" if sport == "mlb" else ", who was in net" if sport == "nhl" else ", who was playing quarterback" if sport == "nfl" else "") + ", and what the ratings were before this game."
        else: t_ += "Home advantage covers most of the gap." if adj else "The ratings have moved since."
        blocks.append({"p": t_})
    try:
        from .stories_game import inside
        how = inside(sport, D, g, story, NOW)      # the whole game, play by play, once its file is out; the box score until then
    except Exception as e: S.STATS["fail"].append(f"upset {sport}: {e}"); how = []
    how = how or _how_it_happened(sport, D, BX, g, w, l); blocks += how
    # where it ranks, and what it means for both teams
    allw = sorted(winp(x) for x in D["games"] if x[6] is not None and x[4] is not None and x[4] != x[5]); rk_ = 1 + sum(p_ < pw for p_ in allw)
    blocks.append({"h": "How rare was it?"})
    blocks.append({"p": (f"By BFS's chances it's the biggest upset of the season so far in {len(allw):,} games. " if rk_ == 1 else f"By BFS's chances it's the {ordinal(rk_)}-biggest upset of the season, out of {len(allw):,} games. " if rk_ <= 25 else "")
                         + f"Long shots do come in: {_calib(D)}, counting every underdog at 30% or less this season."})
    if w in T and l in T:
        def rec_(t): return f"{the(sport)}{nm(D, t)} {'is' if sport in ('ncaam', 'ncaaf') else 'are'} now {T[t]['rec']} and {ordinal(T[t]['rk'])} in BFS Power"
        blocks.append({"p": f"One game moves a rating only a little. {rec_(w)[:1].upper() + rec_(w)[1:]}; {rec_(l)}."})
    sid_u = f"{sport}-upset-{gid}"
    return story(sid_u, sport, "upset", (lambda c: pick(sid_u + "t", f"{nm(D, w)} {'beats' if c else 'beat'} {nm(D, l)} as a {pct(pw, 0)} underdog",
                                              f"{nm(D, w)} {'takes' if c else 'take'} down {nm(D, l)}. BFS gave {'it' if c else 'them'} a {pct(pw, 0)} chance", f"{nm(D, w)} {'shocks' if c else 'shock'} {nm(D, l)}: how a {pct(pw, 0)} shot came in"))(sport in ("ncaam", "ncaaf")),
                 f"The {int(sw)}-{int(sl)} final, " + ("how the game went, who did it" if len(how) > 4 else "what was different in the box score" if how else "how rare it was") + ", and where it ranks among this season's upsets.", blocks, teams=[w, l])


def _how_it_happened(sport, D, BX, g, w, l):
    """the box score of one game against each team's own season: what was different that night"""
    if BX is None: return []
    gid, tt = g[0], g[1]; W_, L_ = the(sport) + nm(D, w), the(sport) + nm(D, l)
    if sport == "nhl":
        dt = day(tt).strftime("%Y-%m-%d"); x = BX[(BX.team == w) & (BX.o_team == l) & (BX.date.astype(str).str[:10] == dt)]
    else: x = BX[(BX.gid == str(gid)) & (BX.team == str(w))]
    if len(x) != 1: return []
    out = [{"h": "How it happened"}]
    if sport == "nhl":
        q = x.iloc[0]; sf, sa = int(q.sog), int(q.o_sog); svw = q.sv / q.o_sog if q.o_sog else 0; svl = q.o_sv / q.sog if q.sog else 0
        t = f"Shots were {sf}-{sa} {'for' if sf > sa else 'against' if sf < sa else 'apiece, level for'} {W_}. "
        t += (f"They were outshot and won it in net: {int(q.sv)} saves on {sa} shots ({svw:.3f}".replace("0.", ".", 1) + f"), against {svl:.3f}".replace("0.", ".", 1) + " at the other end." if sf < sa and svw > svl else
              f"They controlled the puck and earned it; the goalies stopped {svw:.3f} and {svl:.3f}.".replace("0.", ".") if sf > sa else f"The difference was finishing: the goalies stopped {svw:.3f} and {svl:.3f}.".replace("0.", "."))
        return out + [{"p": t}]
    me, op = four(x), four(BX[(BX.gid == str(gid)) & (BX.team == str(l))]) if len(BX[(BX.gid == str(gid)) & (BX.team == str(l))]) else None
    if op is None: return []
    sw, sl = four(BX[BX.team == str(w)]), four(BX[BX.team == str(l)])
    N_ = {"eFG%": "effective field-goal percentage", "TOV%": "turnover rate", "ORB%": "offensive rebound rate", "FT/FGA": "free throws per shot"}; f = lambda k, x_: f"{x_:.2f}" if k == "FT/FGA" else pct(x_)
    rows = [[N_[k][:1].upper() + N_[k][1:], f(k, me[k]), f(k, sw[k]), f(k, op[k]), f(k, sl[k])] for k in N_]
    out.append({"table": {"cols": ["", nm(D, w), "season", nm(D, l), "season"], "rows": rows}})
    SD = {"eFG%": .065, "TOV%": .035, "ORB%": .075, "FT/FGA": .09}; W8 = {"eFG%": 1, "TOV%": .7, "ORB%": .55, "FT/FGA": .4}
    e = sorted(((W8[k] * (x_[k] - s_[k]) / SD[k] * (-1 if k == "TOV%" else 1) * sg_, k, who, x_[k], s_[k]) for x_, s_, who, sg_ in ((me, sw, W_, 1), (op, sl, L_, -1)) for k in N_), key=lambda z: -z[0])
    def say(z): return f"{z[2]} had {'an' if N_[z[1]][0] in 'aeiou' else 'a'} {N_[z[1]]} of {f(z[1], z[3])}, against {f(z[1], z[4])} for the season" if z[1] != "FT/FGA" else f"{z[2]} made {f(z[1], z[3])} free throws per shot, against {f(z[1], z[4])} for the season"
    top = [z for z in e if z[0] > .45][:2]
    if top: t = say(top[0]); out.append({"p": t[:1].upper() + t[1:] + ". " + (("They also" + say(top[1])[len(top[1][2]):] if top[1][2] == top[0][2] else cap1(say(top[1]))) + ". " if len(top) > 1 else "") + ("That's a shooting night, the part of basketball that swings the most from game to game." if all(z[1] == "eFG%" for z in top) else "Those are the numbers that were furthest from normal, and they all point the same way.")})
    else: out.append({"p": "Nothing in the box score was far from either team's normal night. Sometimes a close game just goes to the underdog."})
    return out


EVEN = {"nhl": .15, "mlb": .15}      # a run of opponents this close to average is an average schedule (points a game elsewhere: half a point)

def close_by(sport, u): return f"{CLOSE[sport]} {u} or fewer" if CLOSE[sport] > 1 else f"one {u[:-1]}"      # "one goal", not "1 goal or fewer"


MEND = [   # sentences older stories were published with that were wrong or said nothing (found reading every kind of story on December 23, 2026)
    (("streak", "skid"), None, r"\b1 (goal|run) or fewer", r"one \1"),
    (("chase",), None, r"over his last one game", "over his last game"),
    (("news",), None, r"( fantasy points a game) as the team's [A-Z]+\d(\. His current status on the official injury report: (?!questionable))", r"\1\2"),
    (("deep",), None, r"Turnovers is a habit a staff owns, but it doesn't explain a record like this on its own", "Turnovers are a habit a staff owns, but they don't explain a record like this on their own"),
    (("news",), None, r" He hasn't missed a game this season\.", ""),
    (("calib",), None, r"(is (?:2\.[6-9]|[3-9]\.\d) standard errors [^;]+); with (\d+) games that can still be chance\.", r"\1. With \2 games, chance alone almost never misses by that much."),
    (("calib",), None, r"^\*\*Verdict: mostly right, with one band off\.\*\*(?= The \S+ band is (?:2\.[6-9]|[3-9]\.\d) standard)", "**Verdict: off in at least one place.**"),
    (("quad",), "nhl", r"^Shootout specialists: ", "All offense: "),
    (("close",), "nhl", r"a bounce, a call or a missed kick decides them", "a bounce, a call or an empty-net scramble decides them"),
    (("close",), "nba", r"a bounce, a call or a missed kick decides them", "a bounce, a call or a shot at the buzzer decides them"),
    (("season",), None, r"(shutouts? .*) A lead of (\d) is thin: one good day changes it\.", r"\1"),
    (("season",), None, r", which is about as safe as a lead gets\.", "."),
    (("preview",), None, r"^Don't skip the middle: BFS has a draw at \d+%\.$", ""),
    (("upset",), None, r"games BFS gave 30% or less to the eventual winner: BFS", "counting every underdog at 30% or less, BFS"),
]


# the line under the headline, and paragraphs about a team on the unlucky side
def _side(s):
    if s["kind"] in ("streak", "skid"): s["title"] = re.sub(r"^(Is|What is behind) (?!the )(.+?) (\d+-game (?:win streak|skid))", lambda m: f"{m[1]} the {m[2]} {m[3]}" if s["sport"] in ("nba", "nfl", "nhl", "mlb", "wnba") else m[0], s["title"])
    if s["kind"] == "turn" and isinstance(s.get("dek"), str): s["dek"] = re.sub(r"^[-+\u2212](\d+(?:\.\d+)?) (\w+) a game (better|worse) since", r"\1 \2 a game \3 since", s["dek"])
    if s["kind"] == "regress" and s["sport"] == "nhl":      # no hockey team is ten goals a game better than its opponents: say it with one goal, from the line in the same paragraph
        for x in s["blocks"]:
            if not (isinstance(x, dict) and isinstance(x.get("p"), str)): continue
            m = re.search(r"second-half margin = ([-+\u2212]\d+\.\d+) \+ \*\*([-\u2212]?\d+\.\d+)\*\*", x["p"])
            if m: x["p"] = re.sub(r"\+10 goals a game early is expected to be about \S+ later", f"+1 goal a game early is expected to be about {float(m[1].replace(chr(0x2212), '-')) + float(m[2].replace(chr(0x2212), '-')):+.2f} later", x["p"])
    if s["kind"] == "close":
        for x in s["blocks"]:
            if not (isinstance(x, dict) and isinstance(x.get("p"), str)): continue
            m = re.match(r"They have \*\*([-+\u2212])(\d+\.\d) wins?\*\* against model 2's expectation\.", x["p"])
            if m: x["p"] = f"That leaves them **{m[2]} win{'' if m[2] == '1.0' else 's'} {'ahead of' if m[1] == '+' else 'behind'}** what model 2 expects." + x["p"][m.end():]; s["_low"] = m[1] != "+"
        if s.pop("_low", False):
            for x in s["blocks"]:
                if isinstance(x, dict) and isinstance(x.get("p"), str): x["p"] = x["p"].replace("so a lucky team's close-game record", "so an unlucky team's close-game record")
    if s["kind"] == "upset":      # the chance said twice, a point apart: 27% in one line, 26 times in 100 in the next
        for x in s["blocks"]:
            if isinstance(x, dict) and isinstance(x.get("p"), str): x["p"] = re.sub(r"A (\d+)% underdog should win about \d+ times in 100 tries", r"A \1% underdog should win about \1 times in 100 tries", x["p"])


_CNT = [re.compile(p, re.S) for p in (r"^(?P<n>[^.]+?)(?:'s|') name keeps coming up in .+? stories between them about (?P<w>.+?)\. .+",
        r"^There have been \d+ stories about (?P<n>.+?) and (?P<w>.+?) (?:between|on) (?=[A-Z]).+", r"^(?P<n>.+?) is in the news, and the subject is (?P<w>.+?): \d+ stories .+",
        r"^(?P<n>.+?) has been in the .{2,6} news .+? reports? about (?P<w>.+?) from \d+ outlets.+")]


def mend(s):
    _side(s)
    # before December 28, 2026 a news story counted every headline that named the player as being about its subject
    if s["kind"] == "news":
        for x in s["blocks"][:1]:
            m = next((m for m in (r.match(x.get("p") or "") for r in _CNT) if m), None)
            if m: x["p"] = f"These are the reports that named **{m['n']}** while {m['w']} was in the news, in order and each linked to the outlet that ran it. After them: what is settled, and what the numbers say."
    for kinds, sport, a, b in MEND:
        if s["kind"] not in kinds or sport not in (None, s["sport"]): continue
        for x in s["blocks"]:
            if isinstance(x, dict) and isinstance(x.get("p"), str): x["p"] = re.sub(a, b, x["p"], flags=re.S)
    s["blocks"] = [x for x in s["blocks"] if not (isinstance(x, dict) and x.get("p") == "")]


def played(s, now):
    """is the game this preview is about over by now? (its first paragraph says when it starts; five hours covers the longest)"""
    p = next((b["p"] for b in s["blocks"] if isinstance(b, dict) and isinstance(b.get("p"), str)), "")
    m = re.search(r"(January|February|March|April|May|June|July|August|September|October|November|December) (\d{1,2}), (\d{1,2}):(\d\d) (AM|PM) ET", p)
    if not m: return False
    n = now.astimezone(ET); t = datetime.datetime.strptime(f"{n.year} {m[1]} {m[2]} {m[3]}:{m[4]} {m[5]}", "%Y %B %d %I:%M %p").replace(tzinfo=ET)
    if (t - n).days > 200: t = t.replace(year=n.year - 1)
    if (n - t).days > 200: t = t.replace(year=n.year + 1)
    return n - t > datetime.timedelta(hours=5)


def _calib(D):
    ps = [(g[6], g[4] > g[5]) for g in D["games"] if g[6] is not None and g[4] is not None and g[4] != g[5]]
    dogs = [(1 - p if p > .5 else p, (hw if p <= .5 else not hw)) for p, hw in ps if min(p, 1 - p) <= .3]
    if not dogs: return "none yet"
    exp = sum(p for p, _ in dogs); got = sum(1 for _, w in dogs if w)
    return f"BFS expected the underdog to win {exp:.0f} of {len(dogs)} and they won {got}"


def poll_story(sport, D):
    polls = D.get("polls") or {}
    ap = polls.get("AP Top 25") or next(iter(polls.values()), None)
    if not ap: return None
    T = D["teams"]; rk = {t: T[t]["rk"] for t in T}
    pts = [{"x": int(r), "y": int(rk[t]), "label": T[t].get("ab") or nm(D, t), "id": t, "hi": abs(rk[t] - r) >= 8} for t, r in ap.items() if t in rk and r]
    if len(pts) < 15: return None
    over = sorted(pts, key=lambda p: p["x"] - p["y"])[:3]; under = sorted(pts, key=lambda p: p["y"] - p["x"])[:3]
    rho = float(pd.Series([p["x"] for p in pts]).corr(pd.Series([p["y"] for p in pts]), method="spearman"))
    blocks = [{"p": f"The AP poll is a vote of sportswriters; BFS Power is a formula that only looks at results and opponents. They agree more than they "
                    f"disagree (rank correlation **{rho:.2f}**), but the gaps are where the interesting teams are." if rho >= .7 else
                    f"The AP poll is a vote of sportswriters; BFS Power is a formula that only looks at results and opponents. Right now they agree only "
                    f"partly (rank correlation **{rho:.2f}**, where 1 would be the same order), so the gaps say a lot about who is over- or underrated."},
              {"chart": {"type": "scatter", "title": "AP rank vs BFS rank", "x": "AP poll rank", "y": "BFS Power rank", "pts": pts, "diag": True, "inv": True,
                         "note": "On the diagonal: BFS and the voters agree. Far above or below it: they disagree."}},
              {"p": "Voters like them more than BFS does: " + "; ".join(f"**{nm(D, p['id'], False)}** (AP {p['x']}, BFS {p['y']}: {T[p['id']]['rec']}, schedule faced {f1(T[p['id']].get('sos'))})" for p in over) + "."},
              {"p": "BFS likes them more than the voters do: " + "; ".join(f"**{nm(D, p['id'], False)}** (AP {p['x']}, BFS {p['y']}: margin {f1(T[p['id']].get('mov'))} a game)" for p in under) + "."}]
    wk = datetime.datetime.now(ET).isocalendar()[1]
    return story(f"{sport}-poll-{D['season']}-w{wk}", sport, "poll", (f"The voters have {nm(D, over[0]['id'])} No. {over[0]['x']}. The numbers say {over[0]['y']}" if over[0]["y"] - over[0]["x"] >= under[0]["x"] - under[0]["y"] else
                  f"The numbers like {nm(D, under[0]['id'])} a lot more than the voters do"),
                 "The AP Top 25 next to BFS Power: who the two disagree on most, and why.", blocks, teams=[p["id"] for p in over + under])


# ------------------------------------------------------------------------------------------------ player form
def player_stories(sport, F):
    if not F or F.get("mode") != "in": return []
    out = []
    ps = [p for p in F["players"] if (p.get("own") or 0) >= 40 and p.get("fp_s") and p.get("fp_l15") is not None and (p.get("gp") or 0) >= 8 and (p.get("gl") is None or p["gl"] >= (2 if p.get("grp") == "g" else 4)) and p.get("inj") != "OUT"]   # a player who is out isn't in a slump
    if len(ps) < 10: return []
    sd = np.std([p["fp_l15"] - p["fp_s"] for p in ps]) or 1.0
    hot = max(ps, key=lambda p: (p["fp_l15"] - p["fp_s"]) / max(p["fp_s"], 5) ** .5)
    cold = min(ps, key=lambda p: (p["fp_l15"] - p["fp_s"]) / max(p["fp_s"], 5) ** .5)
    head = HEAD[sport]
    for p, isHot in ((hot, True), (cold, False)):
        d = p["fp_l15"] - p["fp_s"]
        if (d > 0) != isHot: continue
        z = d / sd
        k, r = F["model"].get("k"), F["model"].get("r")
        blocks = [{"p": f"**{p['n']}** ({p.get('tm') or ''} {p['pos']}) is averaging **{p['fp_l15']:.1f}** fantasy points a game over the last 15 days "
                        f"({f"{p['gl']} games, " if p.get("gl") else ""}ESPN's default points scoring), against **{p['fp_s']:.1f}** for the season. That's {abs(round(p['fp_l15'], 1) - round(p['fp_s'], 1)):.1f} {'more' if d > 0 else 'fewer'}. A normal two-week swing for a rostered player is about {sd:.1f}, "
                        f"so this one is {'far bigger' if abs(z) >= 3 else 'much bigger' if abs(z) >= 2 else 'bigger'} than usual."},
                  {"chart": {"type": "odds2", "title": "Fantasy points per game", "rows": [{"k": "Season", "v": p["fp_s"]}, {"k": "Last 15 days", "v": p["fp_l15"]},
                                                                                         {"k": "ESPN projection", "v": p.get("fp_e")}, {"k": "BFS projection", "v": p["fp"]}],
                             "note": "BFS projection = rest of season, per game."}},
                  {"p": f"Should you trust it? Mostly not. In BFS's tests on past seasons, the last 15 days deserved only about "
                        + (f"{round(100 * F['model']['rm'])}% of the weight for how much he plays and less for what he does with it. ESPN's projection counted as much as {F['model']['k1']:.0f} games of the season for his play per minute, and {F['model']['k2']:.0f} for his minutes. " if F["model"].get("k1") else
                           f"{round(100 * r)}% of the weight, and the season so far was blended with ESPN's projection as if that projection were worth {k:.0f} more games. ") + f"That gives **{p['fp']:.1f}** a game from here" + (f", or about **{p['ros']:.0f}** points over his team's {p['left']} remaining games "
                        f"(adjusted for how often he has played)" if p.get("ros") else "") + "."
                        + (f" Status: {p['inj'].replace('_', ' ').lower()}." if p.get("inj") else "")}]
        ms_ = (p.get("season") or {}).get("MIN")
        if p.get("ml") and ms_:                 # did his role change, or only his shooting?
            dm = p["ml"] - ms_
            blocks.append({"p": f"Check the minutes too. He's played {p['ml']:.1f} a game in that stretch, against {ms_:.1f} for the season" + (
                f", so {'more' if isHot else 'less'} playing time is a big part of it, and that lasts only as long as the role does." if abs(dm) >= 4 and (dm > 0) == isHot else
                ". His role hasn't changed much, so this is mostly about how the shots fell." if abs(dm) < 4 else f", so he's doing it in {'fewer' if isHot else 'more'} minutes.")})
        pool = [q for q in F["players"] if (q.get("own") or 0) >= 40 and q.get("grp") == p.get("grp")]
        zs = {k: v for k, v in (p.get("z") or {}).items() if v is not None}
        if zs and len(pool) >= 30:
            rows = [{"k": k, "v": 100.0 * sum(1 for q in pool if (q.get("z") or {}).get(k) is not None and q["z"][k] < v) / max(1, sum(1 for q in pool if (q.get("z") or {}).get(k) is not None))} for k, v in zs.items()]
            blocks.append({"chart": {"type": "pctl", "title": f"{p['n']}: category profile (percentile among rostered players)", "rows": rows,
                                     "note": "100 = best among players rostered in at least 40% of ESPN leagues; 50 = the middle. Rest-of-season projections."}})
            CN = {"PTS": "scoring", "REB": "rebounds", "AST": "assists", "STL": "steals", "BLK": "blocks", "3PM": "threes", "FG%": "field-goal percentage", "FT%": "free-throw percentage",
                  "TO": "avoiding turnovers", "G": "goals", "A": "assists", "+/-": "plus-minus", "PIM": "penalty minutes", "PPP": "power-play points", "SOG": "shots on goal",
                  "ATOI": "ice time", "W": "wins", "GAA": "goals-against average", "SV%": "save percentage", "R": "runs", "HR": "home runs", "RBI": "RBIs", "SB": "steals",
                  "AVG": "batting average", "SV": "saves", "K": "strikeouts", "ERA": "ERA", "WHIP": "WHIP"}
            good = [r for r in rows if r["k"] != "TO"] or rows
            hi_ = max(good, key=lambda r: r["v"]); lo_ = min(rows, key=lambda r: r["v"])
            blocks.append({"p": f"In category leagues he helps most in **{CN.get(hi_['k'], hi_['k'])}** ({ordinal(round(hi_['v']))} percentile) and least in {CN.get(lo_['k'], lo_['k'])} ({ordinal(round(lo_['v']))} percentile). Those are his rest-of-season projections against other rostered players at his position."})
        sid = f"{sport}-form-{'hot' if isHot else 'cold'}-{p['id']}-{NOW.strftime('%Y%W')}"
        out.append(story(sid, sport, "player", pick(sid + "t", f"{'Heating up' if isHot else 'Cooling off'}: {p['n']}", f"{p['n']} is {'on fire' if isHot else 'in a slump'}. Should fantasy managers {'buy' if isHot else 'worry'}?",
                                                     f"{'Hot' if isHot else 'Cold'} streak check: {p['n']}") , f"{round(p['fp_l15'], 1) - round(p['fp_s'], 1):+.1f} fantasy points a game over two weeks. Is it real?",
                         blocks, player={"id": p["id"], "n": p["n"], "hs": f"https://a.espncdn.com/i/headshots/{head}/players/full/{p['id']}.png"}))
    return out


# ------------------------------------------------------------------------------------------------ MMA and boxing
def mma_stories(M):
    out = []; Fi = M["fighters"]
    for e in M.get("upcoming", [])[:1]:
        bs = [b for b in e["bouts"] if b.get("p") is not None][:12]
        if not bs: continue
        main = bs[0]; A, B = Fi.get(main["a"], {}), Fi.get(main["b"], {})
        fav = max(bs, key=lambda b: abs(b["p"] - .5)); sure = [b for b in bs if b.get("strong")]
        tight = min(bs, key=lambda b: abs(b["p"] - .5))
        nmf = lambda i: Fi.get(i, {}).get("n", "?")
        rows = [{"k": f"{nmf(b['a'])} vs {nmf(b['b'])}", "v": b["p"], "wc": b.get("wc")} for b in bs]
        blocks = [{"p": f"**{e['name']}**{', ' + e['venue'] if e.get('venue') else ''}. The main event: **{A.get('n')}** ({A.get('rec') or 'record n/a'}, BFS rating "
                        f"{A.get('elo', 1500):.0f}) vs **{B.get('n')}** ({B.get('rec') or 'record n/a'}, {B.get('elo', 1500):.0f}). BFS gives {(A if main['p'] >= .5 else B).get('n')} a **{pct(max(main['p'], 1 - main['p']), 0)}** chance."},
                  {"chart": {"type": "fight", "title": "BFS win chance for the first-named fighter, every bout", "rows": rows}},
                  {"p": f"Biggest favorite on the card: {nmf(fav['a']) if fav['p'] >= .5 else nmf(fav['b'])} at {pct(max(fav['p'], 1 - fav['p']), 0)}. "
                        f"Closest call: {nmf(tight['a'])} vs {nmf(tight['b'])}, {round(100 * tight['p'])}%-{100 - round(100 * tight['p'])}%. "
                        "The chances weigh each fighter's rating, age and size, his last few results, and the betting line once there is one."}]
        if sure: blocks.append({"p": f"Strong Picks: {', '.join(nmf(b['a'] if b['p'] > .5 else b['b']) for b in sure)}. Over ten years of UFC fights, picks this sure were right {pct(M['model']['test']['strong'][0] / M['model']['test']['strong'][1], 0)} of the time."})
        out.append(story(f"mma-preview-{e['id']}", "mma", "preview", f"{e['name']}: BFS picks for every fight", "Win chances from BFS's UFC ratings.", blocks, event=e["id"]))
    for e in M.get("recent", [])[:1]:
        bs = [b for b in e["bouts"] if b.get("p") is not None and b.get("res") in (0.0, 1.0)]
        if len(bs) < 4: continue
        right = sum((b["p"] > .5) == (b["res"] == 1.0) for b in bs)
        ups = sorted(bs, key=lambda b: b["p"] if b["res"] == 1.0 else 1 - b["p"])[:3]
        nmf = lambda i: Fi.get(i, {}).get("n", "?")
        def W(b): return (nmf(b["a"]), nmf(b["b"]), b["p"]) if b["res"] == 1.0 else (nmf(b["b"]), nmf(b["a"]), 1 - b["p"])
        txt = "; ".join(f"**{w}** beat {l} as a {pct(p, 0)} pick" + (" (finish)" if b["m"] == "FIN" else " (decision)") for b in ups for (w, l, p) in [W(b)] if p < .5)
        blocks = [{"p": f"BFS picked **{right} of {len(bs)}** bouts right at {e['name']}, each pick made before the event."
                        + (f" The upsets: {txt}." if txt else " No underdog won.")},
                  {"chart": {"type": "fight", "title": "Pre-fight BFS chance for the winner", "rows": [{"k": f"{W(b)[0]} def. {W(b)[1]}", "v": W(b)[2]} for b in bs]}}]
        out.append(story(f"mma-recap-{e['id']}", "mma", "recap", f"{e['name']} recap: how the BFS picks did", f"{right} of {len(bs)} right.", blocks, event=e["id"]))
    return out


def boxing_stories(B):
    if not B or not B.get("men"): return []
    out = []
    und = [d for d in B["men"] + B.get("women", []) if d["status"] == "undisputed"]
    uni = [d for d in B["men"] + B.get("women", []) if d["status"] == "unified"]
    if und or uni:
        blocks = [{"p": f"There are four major sanctioning bodies (WBA, WBC, IBF, WBO). A fighter who holds all four belts in a division is **undisputed**; two or "
                        f"three make him or her **unified**. Right now: {len(und)} undisputed and {len(uni)} unified divisions, men's and women's."},
                  {"table": {"cols": ["Division", "Champion", "Belts"], "rows": [[d["div"] + (" (W)" if d in B.get("women", []) else ""), d["top"], ", ".join(d["belts"])] for d in und + uni]}},
                  {"p": "Source: Wikipedia's lists of current world champions (CC BY-SA 4.0), refreshed every few hours."}]
        out.append(story(f"boxing-belts-{NOW.strftime('%Y%m')}", "boxing", "belts", "Boxing's belt tracker: who is undisputed right now", "Every division where one fighter holds two or more of the four major belts.", blocks))
    return out


# ------------------------------------------------------------------------------------------------ run
# how often each kind may run (days): event stories (upsets, streaks, previews, recaps) publish when the event happens;
# analysis kinds wait their turn so the feed stays varied, and come sooner when a sport has had a quiet week
COOL = {"close": 9, "poisson": 30, "regress": 20, "sim": 6, "calib": 20, "quad": 13, "home": 27, "sched": 13, "conf": 13, "corr": 27, "luck": 13, "poll": 6, "market": 5}
PER_RUN = 2                    # new analysis pieces per sport per run, at most


SUBS = ("diagnosis", "game", "unit", "hidden", "impact", "without", "breakout"); SP_ = ("nfl", "nba", "nhl", "ncaam", "ncaaf", "wnba", "mlb", "epl", "laliga", "bund", "seriea", "ligue1", "mls")


def slot(s):
    """the hour (UTC) from which a new daily piece may come out: spread from 6 in the morning to 4 in the afternoon Eastern, a different kind each hour. Everything
    about something that just happened (a game, an upset, news, a streak) comes out at once. An hour the job skips is made up for by the next one"""
    if s["sport"] not in SP_ or s["kind"] not in ("deep", "season") or s.get("sub") == "game": return 0
    i = SP_.index(s["sport"]); return 11 + (2 * i + (3 * SUBS.index(s["sub"]) if s.get("sub") in SUBS else 5)) % 11


def build():
    from . import stories_models as M
    old = []
    try: old = json.load(open(os.path.join(OUT, "stories.json"))).get("stories", [])
    except Exception: pass
    X.story = story
    first_of = {s["id"]: s.get("first", s["at"]) for s in old}
    def last(sport, kind, team=None):
        ts = [s.get("first", s["at"]) for s in old if s["sport"] == sport and s["kind"] == kind and (team is None or s.get("team") == team)]
        return max(ts) if ts else None
    def age_days(iso): return (NOW - datetime.datetime.fromisoformat(iso)).total_seconds() / 86400 if iso else 1e9
    def recent_count(sport, days=7): return sum(1 for s in old if s["sport"] == sport and age_days(s.get("first", s["at"])) <= days)
    new = []
    from . import stories_soccer as SO
    vegas = None
    try: vegas = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "params.json")))["nfl"]["market"].get("vegas")
    except Exception: pass
    for sport in ("nba", "nhl", "mlb", "ncaam", "ncaaf", "nfl", "wnba"):
        try: D = json.load(open(os.path.join(OUT, f"{sport}.json")))
        except Exception: continue
        if D.get("state") != "in": continue
        BX = box(sport, D["season"]) if sport in ("nba", "ncaam", "nhl", "wnba") else None
        def opt(n):
            try: return json.load(open(os.path.join(OUT, f"{n}.json")))
            except Exception: return None
        FAN, ADV = opt(f"{sport}_fantasy") if sport in ("nba", "nhl", "mlb", "wnba") else None, opt(f"adv_{sport}")
        quiet = recent_count(sport) < 4                  # a quiet week: analysis comes around sooner
        # event stories: written whenever the event is there (an existing id is just updated)
        gens = [lambda: power_story(sport, D), lambda: upset_story(sport, D, BX), *[lambda: PV.preview(sport, D, story, BX, four, FAN, ADV, but=[s["id"].split("-preview-", 1)[1] for s in new if s["kind"] == "preview" and s["sport"] == sport])] * {"nba": 3, "nhl": 3, "ncaam": 2, "nfl": 3, "ncaaf": 2}.get(sport, 1)]
        for gfn in gens:
            try:
                s = gfn()
                if s: new.append(s)
            except Exception as e:
                import traceback; traceback.print_exc(); S.STATS["fail"].append(f"story {sport}: {e}")
        if SO.season_over(D, 5): continue          # nothing left to play: the final rankings are the last word
        cands = sorted(D["order"], key=lambda t: D["teams"][t]["rk"])[: (60 if sport in ("ncaam", "ncaaf") else 40)]
        for hot in (True, False):
            n = 0
            for t in cands:
                try: s = streak_story(sport, D, BX, t, hot)
                except Exception:
                    import traceback; traceback.print_exc(); s = None
                if s: new.append(s); n += 1
                if n >= 2: break
        try:
            new += player_stories(sport, FAN if sport != "wnba" else None)
        except Exception as e:
            S.STATS["fail"].append(f"player stories {sport}: {e}")
        # analysis: each kind when it is due (or to keep this week's piece current), the most newsworthy first
        recent_turn = {s.get("team") for s in old if s["sport"] == sport and s["kind"] == "turn" and age_days(s.get("first", s["at"])) < 21}
        ana = [("luck", lambda: luck_story(sport, D)), ("sim", lambda: X.sim_story(sport, D, story, NOW)), ("calib", lambda: X.calib_story(sport, D, story, NOW)),
               ("quad", lambda: X.quad_story(sport, D, story, NOW)), ("home", lambda: X.home_story(sport, D, story, NOW)),
               ("sched", lambda: X.sched_story(sport, D, story, NOW)), ("market", lambda: X.market_story(sport, D, story, NOW, vegas)),
               ("conf", lambda: X.conf_story(sport, D, story, NOW)), ("corr", lambda: X.corr_story(sport, D, story, NOW, BX, four, pdo)),
               ("turn", lambda: X.turn_story(sport, D, story, NOW, BX, four, pdo, recent_turn)),
               ("close", lambda: M.close_story(sport, D, story, NOW)), ("poisson", lambda: M.poisson_story(sport, D, story, NOW)),
               ("regress", lambda: M.regress_story(sport, D, story, NOW))]
        if sport in ("ncaam", "ncaaf"): ana.append(("poll", lambda: poll_story(sport, D)))
        fresh = []
        for kind, fn in ana:
            try: s = fn()
            except Exception as e:
                import traceback; traceback.print_exc(); S.STATS["fail"].append(f"story {sport} {kind}: {e}"); s = None
            if not s: continue
            if s["id"] in first_of: new.append(s); continue           # this week's piece already ran: keep its numbers current
            cd = COOL.get(kind, 0) * (0.5 if quiet else 1.0)
            if kind != "turn" and age_days(last(sport, kind)) < cd: continue
            fresh.append(s)
        for _ in range(PER_RUN):
            if not fresh: break
            kinds_now = [x["kind"] for x in new if x["id"] not in first_of]
            b = max(fresh, key=lambda s: s.get("score", 0.3) - 0.15 * kinds_now.count(s["kind"]))
            fresh.remove(b); new.append(b)
    # deep dives (sports/stories_deep.py): long analysis pieces, at most one of each kind per league a day
    try:
        from .stories_deep import bb_deep
        for sport in ("nba", "ncaam", "wnba"):
            try: D = json.load(open(os.path.join(OUT, f"{sport}.json")))
            except Exception: continue
            if D.get("state") != "in" or SO.season_over(D, 5): continue
            def opt(n):
                try: return json.load(open(os.path.join(OUT, f"{n}.json")))
                except Exception: return None
            try: new += bb_deep(sport, D, story, NOW, S.sdv, old, ADV=opt(f"adv_{sport}"), FAN=opt(f"{sport}_fantasy"))
            except Exception as e:
                import traceback; traceback.print_exc(); S.STATS["fail"].append(f"deep {sport}: {e}")
        try:
            D = json.load(open(os.path.join(OUT, "nhl.json")))
            if D.get("state") == "in" and not SO.season_over(D, 5):
                from .stories_deep_nhl import nhl_deep
                try: FN = json.load(open(os.path.join(OUT, "nhl_fantasy.json")))
                except Exception: FN = None
                new += nhl_deep(D, story, NOW, S.sdv, old, FAN=FN)
        except Exception as e:
            import traceback; traceback.print_exc(); S.STATS["fail"].append(f"deep nhl: {e}")
        try:
            D = json.load(open(os.path.join(OUT, "nfl.json")))
            if D.get("state") == "in" and not SO.season_over(D, 5):
                from .stories_deep_nfl import nfl_deep
                new += nfl_deep(D, story, NOW, S, old)
        except Exception as e:
            import traceback; traceback.print_exc(); S.STATS["fail"].append(f"deep nfl: {e}")
    except Exception as e: S.STATS["fail"].append(f"deep stories: {e}")
    try:
        from .stories_soccer import soccer_stories
        def load_lg(lg):
            try: return json.load(open(os.path.join(OUT, f"{lg}.json")))
            except Exception: return None
        new += soccer_stories(load_lg, story, NOW, ET, last, age_days)
    except Exception as e: S.STATS["fail"].append(f"soccer stories: {e}")
    for f, fn in (("mma.json", mma_stories), ("boxing.json", boxing_stories)):
        try: new += fn(json.load(open(os.path.join(OUT, f))))
        except Exception as e: S.STATS["fail"].append(f"stories {f}: {e}")
    # the night's insane individual games (sports/stories_perf.py): every one that clears the bar, at most PERF_DAY new a day, rarest first
    try:
        from .stories_perf import perf_stories
        P = perf_stories(story, NOW)
        today = NOW.astimezone(ET).date().isoformat()
        done_today = sum(1 for s in old if s.get("kind") == "perf" and datetime.datetime.fromisoformat(s.get("first", s["at"])).astimezone(ET).date().isoformat() == today)
        room = max(0, PERF_DAY - done_today)
        for s in sorted(P, key=lambda s: -s.get("score", 0)):
            if s["id"] in first_of: new.append(s)
            elif room > 0: new.append(s); room -= 1
    except Exception as e:
        import traceback; traceback.print_exc(); S.STATS["fail"].append(f"perf stories: {e}")
    # a record in reach, or the best season in years (sports/stories_chase.py)
    try:
        from .stories_chase import chase_stories
        def load_c(n):
            try: return json.load(open(os.path.join(OUT, f"{n}.json")))
            except Exception: return None
        new += chase_stories(load_c, story, NOW, old)
    except Exception as e:
        import traceback; traceback.print_exc(); S.STATS["fail"].append(f"chase stories: {e}")
    # how a game was won, play by play (sports/stories_game.py): the best ones of the last nights, a few a day per league
    try:
        from .stories_game import game_stories
        def load_g(n):
            try: return json.load(open(os.path.join(OUT, f"{n}.json")))
            except Exception: return None
        new += game_stories(load_g, story, NOW, old + new)
    except Exception as e:
        import traceback; traceback.print_exc(); S.STATS["fail"].append(f"game stories: {e}")
    # what a player does that his stats don't show (sports/stories_impact.py): one long piece a day for the NFL, the NBA and the NHL
    try:
        from .stories_impact import impact_stories
        def load_i(n):
            try: return json.load(open(os.path.join(OUT, f"{n}.json")))
            except Exception: return None
        new += impact_stories(load_i, story, NOW, old)
    except Exception as e:
        import traceback; traceback.print_exc(); S.STATS["fail"].append(f"impact stories: {e}")
    # one season piece a day per league in season (standings tiers, stat races, risers and fallers, award ladders)
    try:
        from .stories_season import season_stories
        def load_any(n):
            try: return json.load(open(os.path.join(OUT, f"{n}.json")))
            except Exception: return None
        new += season_stories(load_any, story, NOW, ET)
    except Exception as e:
        import traceback; traceback.print_exc(); S.STATS["fail"].append(f"season stories: {e}")
    # real-world news explainers (sports/stories_news.py): when reports pile up about a player (a retirement, a trade, an injury)
    try:
        from .stories_news import news_stories
        def load_n(n):
            try: return json.load(open(os.path.join(OUT, f"{n}.json")))
            except Exception: return None
        new += news_stories(load_n, story, NOW, S, old)
    except Exception as e:
        import traceback; traceback.print_exc(); S.STATS["fail"].append(f"news stories: {e}")
    # new long reads and season pieces come out through the day, not all at midnight
    new = [s for s in new if s["id"] in first_of or NOW.hour >= slot(s)]
    seen = set(); new = [s for s in new if not (s["id"] in seen or seen.add(s["id"]))]
    ids = {s["id"] for s in new}
    cut = (NOW - datetime.timedelta(days=KEEP_DAYS)).isoformat()
    # a story keeps its first publish time; its numbers update while its subject is current
    for s in new: s["first"] = first_of.get(s["id"], s["at"]); s.pop("score", None)
    kept = [s for s in old if s["id"] not in ids and s.get("first", s["at"]) >= cut]
    # older performance pieces: the dek names what was counted ("Only 435 45-point games"), from the story's own rarity line
    for s in kept:
        if s["kind"] == "perf" and "like it" in s.get("dek", ""):
            m = next((re.search(r"only ([\d,]+) (.+?), about one in", b.get("p", "")) for b in s["blocks"] if isinstance(b, dict) and "there have been only" in b.get("p", "")), None)
            if m: s["dek"] = re.sub(r"Only [\d,]+ (games )?like it", f"Only {m.group(1)} {m.group(2)}", s["dek"])
    for s in kept: mend(s)
    # the same subject written twice within three days (a fault fixed on December 21, 2026): only the newest stays
    subj = lambda s: (s["sport"], s.get("sub"), s.get("fact") or s.get("team")) if s["kind"] == "deep" else None
    newest = {}
    for s in sorted(new + kept, key=lambda s: s.get("first", s["at"])):
        if subj(s): newest.setdefault(subj(s), []).append(s)
    gone = {x["id"] for L in newest.values() for x, y in zip(L, L[1:]) if x["id"] not in ids and (datetime.datetime.fromisoformat(y.get("first", y["at"])) - datetime.datetime.fromisoformat(x.get("first", x["at"]))).total_seconds() < 3 * 86400}
    kept = [s for s in kept if s["id"] not in gone]
    # a season that has ended gets one final rankings story: weekly ones written after its last game leave
    fin = {s["id"][:-5]: s for s in new + kept if s["id"].endswith("-final") and s["kind"] == "power"}
    kept = [s for s in kept if not (s["kind"] == "power" and any(s["id"].startswith(k + "w") and s["at"] > f["since"] for k, f in fin.items()))]
    # a preview leaves when its game has been played, and older titles get the fixes newer ones have
    kept = [s for s in kept if not (s["kind"] == "preview" and (age_days(s["at"]) > 3 or played(s, NOW)))]
    for s in kept:
        s["title"] = s["title"].replace("Serie An", "Serie A"); s["title"] = s["title"][:1].upper() + s["title"][1:]
        s["blocks"] = [b for b in s["blocks"] if not (isinstance(b, dict) and (b.get("hook") or b.get("kick")))]
    # one season piece per league per (Eastern) day: an earlier one from the same day is replaced, not stacked
    etd = lambda s: datetime.datetime.fromisoformat(s.get("first", s["at"])).astimezone(ET).date()
    sday = {(s["sport"], etd(s)) for s in new if s["kind"] == "season"}
    kept = [s for s in kept if not (s["kind"] == "season" and (s["sport"], etd(s)) in sday)]
    # deep dives and hockey game stories written before version 2 are retired: hockey goals against left out empty-net goals, and the "will it
    # last" sections made claims that BFS's own measurements (sports/lasts.json) later contradicted. New ones take their place every day.
    kept = [s for s in kept if s.get("v", 1) >= 2 or not (s["kind"] == "deep" or (s["kind"] == "perf" and s["sport"] == "nhl"))]
    # a deep dive that would fail the checks (a missing number, too short) is dropped here rather than failing the whole file
    try:
        from .deep_check import deep_problem
        from .deep_check import news_problem
        drop = [s["id"] for s in new + kept if (s.get("kind") == "deep" and deep_problem(s)) or (s.get("kind") == "news" and news_problem(s))]
        if drop: print("deep dives dropped:", drop, flush=True)
        new = [s for s in new if s["id"] not in drop]; kept = [s for s in kept if s["id"] not in drop]
    except Exception as e: S.STATS["fail"].append(f"deep check: {e}")
    # a streak piece that came out after a team's last game (it asks how worried to be about a season that is over) goes
    over = set(); DD = {}
    for s in kept:
        if s["kind"] not in ("streak", "skid") or not s.get("team"): continue
        try:
            D = DD.get(s["sport"]) or DD.setdefault(s["sport"], json.load(open(os.path.join(OUT, f"{s['sport']}.json")))); t = str(s["team"])
            if done(s["sport"], D, t) and datetime.datetime.fromisoformat(s.get("first", s["at"])) > day(max(g[1] for g in D["games"] if t in g[2:4])): over.add(s["id"])
        except Exception as e: S.STATS["fail"].append(f"streak check: {e}")
    if over: print("streak pieces dropped, season over:", sorted(over), flush=True)
    kept = [s for s in kept if s["id"] not in over]
    out = finish(new + kept); allst = out["stories"]
    from collections import Counter
    print(f"stories: {len(new)} written or updated this run ({sum(1 for s in new if s['id'] not in first_of)} new), {len(allst)} kept;",
          dict(Counter((s['sport'], s['kind']) for s in new)), flush=True)
    return out


def finish(L):
    """the last steps for every story, the hourly ones and the breaking ones: chart guides, house style, and both files saved"""
    allst = sorted(L, key=lambda s: s["first"], reverse=True)[:400]
    # every story teaches: how to read each chart (worked through with its own numbers), the idea behind it, and the terms it uses
    from .explain import enrich
    DS = {}
    for s in allst:
        sp = s.get("sport")
        if sp not in DS:
            try: DS[sp] = json.load(open(os.path.join(OUT, f"{sp}.json")))
            except Exception: DS[sp] = None
        # an older streak piece gets the "the" its headline should have had, and its words about an average schedule put right
        if s.get("kind") in ("streak", "skid") and sp in ("nba", "nhl", "nfl", "mlb", "wnba"):
            n_ = (((DS[sp] or {}).get("teams") or {}).get(s.get("team")) or {}).get("n")
            if n_: s["title"] = cap1(re.sub(r"(?<![Tt]he )" + re.escape(n_), "the " + n_, s["title"]))
            for b in s["blocks"]:
                if isinstance(b.get("p"), str): b["p"] = re.sub(r"(\*\*[+\-−]?0\.0\*\* in BFS Power) \((?:better|worse) than average\)", r"\1 (about average)", b["p"]).replace("were outscored by opponents by", "were outscored by")
        # every chart gets its folded 'How to read this chart' box; stories that carry their own analysis get only that
        enrich(s, DS[sp], charts_only=s.get("kind") in ("deep", "news", "close", "poisson", "regress", "chase", "case"))
    # house style and grammar on every sentence (a/an before numbers, "1 assist", doubled words, stray spaces): sports/prose.py
    from . import prose
    allst = [prose.walk(s, prose.fix) for s in allst]
    out = {"at": NOW.isoformat(timespec="minutes"), "stories": allst}
    os.makedirs(OUT, exist_ok=True)
    S.dump(out, os.path.join(OUT, "stories.json"))
    heads(out)
    return out


def breaking():
    """the news desk's quick pass (sports/breaking.py, every ten minutes): only the explainers built from fresh reports, on top of the stories
    already there. True when a story is new or says something new; otherwise nothing is written."""
    from .stories_news import news_stories
    from .deep_check import news_problem
    def load(n):
        try: return json.load(open(os.path.join(OUT, f"{n}.json")))
        except Exception: return None
    old = load("stories")["stories"]; by = {s["id"]: s for s in old}
    new = [s for s in news_stories(load, story, NOW, S, old) if not news_problem(s)]
    text = lambda s: [b["p"] for b in s["blocks"] if isinstance(b, dict) and b.get("p") and not b.get("x")]
    from . import prose
    new = [s for s in new if s["id"] not in by or set(text(prose.walk(s, prose.fix))) - set(text(by[s["id"]]))]
    if not new: return False
    for s in new: s["first"] = (by.get(s["id"]) or s).get("first", s["at"]); s.pop("score", None)
    ids = {s["id"] for s in new}; kept = [s for s in old if s["id"] not in ids]
    for s in kept: mend(s)
    finish(new + kept)
    print("breaking:", [s["title"] for s in new], flush=True)
    return True


def heads(out):
    """The front of every story, for the news pages: no text beyond its first lines, and the badge and colors of the teams in it."""
    L, T = [], {}
    for s in out["stories"]:
        h = {k: s[k] for k in ("id", "sport", "kind", "at", "first", "title", "dek", "team", "teams", "player", "v") if s.get(k) is not None}; B = s.get("blocks") or []
        p = next((b["p"] for b in B if b.get("p")), None); c = next((b["chart"].get("type") for b in B if b.get("chart")), None) or ("table" if any(b.get("table") for b in B) else None)
        if p: h["p"] = p if len(p) <= 260 else p[:260]
        if c: h["ct"] = c
        for t in [s["team"]] if s.get("team") else (s.get("teams") or []): T.setdefault(s["sport"], set()).add(str(t))
        L.append(h)
    teams = {}
    for sp, ids in T.items():
        try: D = json.load(open(os.path.join(OUT, sp + ".json"), encoding="utf-8")).get("teams", {})
        except Exception: continue
        teams[sp] = {t: {k: D[t][k] for k in ("c", "c2", "logo", "ab", "s", "n") if D[t].get(k)} for t in sorted(ids) if t in D}
    S.dump({"at": out["at"], "teams": teams, "stories": L}, os.path.join(OUT, "stories_head.json"))


if __name__ == "__main__":
    heads(json.load(open(os.path.join(OUT, "stories.json"), encoding="utf-8"))) if sys.argv[1:] == ["heads"] else build()
