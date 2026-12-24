"""BFS deep dives for the NHL: the same three kinds as basketball (sports/stories_deep.py), built on hockey's own numbers.

From the open NHL box scores (sportsdataverse team, skater and goalie box scores) and BFS's ratings (data/nhl.json):
  goals on shots  = shots on goal minus the other goalie's saves (shootout goals left out), so shooting and save percentage add up
  shot share      = shots on goal for / (for + against): the box-score stand-in for puck possession
  SH% / SV%       = goals on shots / shots; saves / shots against.  PDO = SH% + SV% (x100): around 100 for everyone over time
  goals saved above average (GSAA) = saves - shots against x league save percentage: how many goals a goalie has saved
                    compared with an average goalie facing the same number of shots
  goal components = the four parts of a team's goal margin against an average team, in goals a game: shots for (shots above
                    average x league SH%), shots against, finishing (SH% above average x shots), goaltending (SV% above average
                    x shots against). They add up to the margin from goals on shots.
"""
import math, re, datetime
import numpy as np, pandas as pd
from .teams import NHL_ABBR
from .stories_deep import (sg, pc, ordn, rec, plural, cap, fl, nice_date, table, pick, rk_txt, poss_, surname, next_games, to_now, late_box)
from .stories_deep import n1 as _n1
from .lasts import r as LR, f2, seasons as LN, L as LASTS, shuffle_p, chance



def n1(x, d=1):
    """numbers as the league prints them: a save percentage is .905, not 0.905"""
    s = _n1(x, d); return s[1:] if d == 3 and s.startswith("0.") else s


def ends(cs):
    """the best and the worst of the four parts of a team's goal margin, in a sentence that stays true when all four are good (or bad)"""
    hi, lo = cs[-1], cs[0]
    a = f"The best part of their game is {hi[0].lower()} ({sg(hi[1], 2)} goals a game against an average team" + (", still below average)" if hi[1] < 0 else ")")
    b = f"the weakest is {lo[0].lower()} ({sg(lo[1], 2)}" + (", still better than average)" if lo[1] > 0 else ")")
    return f"{a}; {b}."


def _min(s):
    try:
        m, x = str(s).split(":"); return int(m) + int(x) / 60
    except Exception: return 0.0


def _frac(s):
    try:
        a, b = str(s).split("/"); return int(a), int(b)
    except Exception: return 0, 0


def load(season, sdv):
    tb = sdv("nhl_team_boxscores", f"team_box_{season}", refresh=True)
    sk = sdv("nhl_skater_boxscores", f"skater_box_{season}", refresh=True)
    gb = sdv("nhl_goalie_boxscores", f"goalie_box_{season}", refresh=True)
    if tb is None or sk is None or gb is None: return None
    ok = lambda d: d[d.game_id.astype(str).str[4:6].isin(["02", "03"])].copy()
    tb, sk, gb = ok(tb), ok(sk), ok(gb)
    T = pd.DataFrame({"gid": tb.game_id.astype(str), "team": tb.team_abbrev.map(NHL_ABBR), "date": pd.to_datetime(tb.game_date),
                      "home": tb.home_away.astype(str).eq("home"), "g": tb.goals, "ga": tb.goals_against, "sog": tb.shots_on_goal, "sv": tb.saves,
                      "pim": tb.pim, "hits": tb.hits, "blk": tb.blocked_shots, "gv": tb.giveaways, "tk": tb.takeaways, "ppg": tb.power_play_goals,
                      "fo": tb.faceoff_win_pctg})
    O = T.drop(columns=["date", "home"]).rename(columns=lambda c: c if c == "gid" else "o_" + c)
    T = T.merge(O, on="gid"); T = T[T.team != T.o_team].rename(columns={"o_team": "opp"}).dropna(subset=["team", "opp"])
    T["ga"] = T.o_g                    # the box score's own goals_against leaves out empty-net goals (one game in five), so use what the other team scored
    T["gs"] = T.sog - T.o_sv; T["gas"] = T.o_sog - T.sv          # goals on shots, for and against (no shootout goals)
    T["m"] = T.g - T.ga
    S = pd.DataFrame({"gid": sk.game_id.astype(str), "team": sk.team_abbrev.map(NHL_ABBR), "pid": sk.player_id.astype(str), "name": sk.player_name.astype(str),
                      "pos": sk.position.astype(str), "date": pd.to_datetime(sk.game_date), "g": sk.goals, "a": sk.assists, "pts": sk.points, "pm": sk.plus_minus,
                      "pim": sk.pim, "hits": sk.hits, "ppg": sk.power_play_goals, "sog": sk.shots_on_goal, "toi": sk.toi.map(_min), "blk": sk.blocked_shots,
                      "gv": sk.giveaways, "tk": sk.takeaways})
    Gd = pd.DataFrame({"gid": gb.game_id.astype(str), "team": gb.team_abbrev.map(NHL_ABBR), "pid": gb.player_id.astype(str), "name": gb.player_name.astype(str),
                       "date": pd.to_datetime(gb.game_date), "sa": gb.shots_against, "sv": gb.saves, "ga": gb.goals_against, "toi": gb.toi.map(_min),
                       "start": gb.starter.fillna(False).astype(bool), "dec": gb.decision.astype(str)})
    es = gb.even_strength_shots_against.map(_frac); pp = gb.power_play_shots_against.map(_frac)
    Gd["es_sv"] = [a for a, b in es]; Gd["es_sa"] = [b for a, b in es]; Gd["pk_sv"] = [a for a, b in pp]; Gd["pk_sa"] = [b for a, b in pp]
    return T.sort_values("date").reset_index(drop=True), S[S.toi > 0].sort_values("date").reset_index(drop=True), Gd[Gd.toi > 0].sort_values("date").reset_index(drop=True)


def factors(g):
    s = g.sum(numeric_only=True); n = len(g)
    if not n or s.sog <= 0 or s.o_sog <= 0: return None
    r = {"g": n, "w": int((g.m > 0).sum()), "l": int((g.m < 0).sum()), "gf": s.g / n, "ga": s.ga / n, "m": s.m / n,
         "sf": s.sog / n, "sa": s.o_sog / n, "share": s.sog / (s.sog + s.o_sog), "sh": s.gs / s.sog, "svp": s.sv / s.o_sog,
         "ppg": s.ppg / n, "o_ppg": s.o_ppg / n, "pim": s.pim / n, "o_pim": s.o_pim / n, "hits": s.hits / n, "blk": s.blk / n,
         "gv": s.gv / n, "tk": s.tk / n, "fo": g.fo.mean(), "gsm": (s.gs - s.gas) / n}
    r["pdo"] = 100 * (r["sh"] + r["svp"])
    return r


def league(T, teams, Gd=None):
    TT = T[T.team.isin(teams)]; L = factors(TT)
    # what an average goalie stops, from the goalies' own lines: the team number counts empty-net goals as shots nobody stopped
    if L: L["gsvp"] = float(Gd.sv.sum() / max(Gd.sa.sum(), 1)) if Gd is not None else L["svp"]
    return L, {t: f for t, g in TT.groupby("team") if (f := factors(g))}


def components(f, L):
    """the team's goal margin (on shots) against an average team, split into four parts, in goals a game"""
    return {"Shot volume (for)": (f["sf"] - L["sf"]) * L["sh"], "Shot volume (against)": -(f["sa"] - L["sa"]) * (1 - L["svp"]),
            "Finishing (shooting %)": (f["sh"] - L["sh"]) * f["sf"], "Goaltending (save %)": (f["svp"] - L["svp"]) * f["sa"]}


def rank(per, t, key, high=True):
    vals = [v[key] for v in per.values() if v.get(key) is not None and not (isinstance(v[key], float) and math.isnan(v[key]))]
    x = per[t][key]
    return 1 + sum(1 for v in vals if (v > x if high else v < x)), len(vals)


def full_names(S, FAN):
    """'B. Tkachuk' (FLA) -> 'Brady Tkachuk', through the NHL fantasy list (team + first initial + last name)"""
    from .advanced import key as k_, NHL_AB
    look = {}; one = {}
    for p in (FAN or {}).get("players") or []:
        parts = str(p["n"]).split(" ")
        kk = (k_(parts[0])[:1], k_(" ".join(parts[1:])))
        look[(kk, p.get("tm"))] = p["n"]; one.setdefault(kk, []).append(p["n"])
    out = {}
    for (pid, nm, tm) in S[["pid", "name", "team"]].drop_duplicates("pid").itertuples(index=False):
        parts = nm.split(" "); kk = (k_(parts[0])[:1], k_(" ".join(parts[1:])))
        ab = next((a for a, i in NHL_ABBR.items() if i == tm), None)
        out[pid] = look.get((kk, NHL_AB.get(ab, ab))) or (one[kk][0] if len(one.get(kk, [])) == 1 else nm)
    return out


def skaters(S, t, gids=None, names=None):
    s = S[(S.team == t) & (S.gid.isin(gids) if gids is not None else True)]
    if not len(s): return pd.DataFrame()
    g = s.groupby("pid").agg(name=("name", "last"), pos=("pos", "last"), gp=("gid", "nunique"), toi=("toi", "mean"), g=("g", "sum"), a=("a", "sum"),
                             pts=("pts", "sum"), pm=("pm", "sum"), sog=("sog", "sum"), hits=("hits", "sum"), blk=("blk", "sum"), ppg=("ppg", "sum"), pim=("pim", "sum")).reset_index()
    if names: g["name"] = g.pid.map(lambda p: names.get(p)).fillna(g.name)
    g["ppgm"] = g.pts / g.gp; g["shp"] = g.g / g.sog.where(g.sog > 0)
    return g.sort_values("toi", ascending=False).reset_index(drop=True)


def goalies(Gd, t, lg_sv, names=None, gids=None):
    s = Gd[(Gd.team == t) & (Gd.gid.isin(gids) if gids is not None else True)]
    if not len(s): return pd.DataFrame()
    g = s.groupby("pid").agg(name=("name", "last"), gp=("gid", "nunique"), gs=("start", "sum"), sa=("sa", "sum"), sv=("sv", "sum"), ga=("ga", "sum"),
                             es_sv=("es_sv", "sum"), es_sa=("es_sa", "sum"), pk_sv=("pk_sv", "sum"), pk_sa=("pk_sa", "sum"),
                             w=("dec", lambda d: int((d == "W").sum())), l=("dec", lambda d: int((d == "L").sum())), o=("dec", lambda d: int((d == "O").sum()))).reset_index()
    if names: g["name"] = g.pid.map(lambda p: names.get(p)).fillna(g.name)
    g["svp"] = g.sv / g.sa.where(g.sa > 0); g["gsaa"] = g.sv - g.sa * lg_sv
    return g.sort_values("gs", ascending=False).reset_index(drop=True)


def games_lost(T, S, t):
    G = T[T.team == t].sort_values("date"); gl = list(G.gid)
    out = []
    for pid, g in S[S.team == t].groupby("pid"):
        if g.toi.mean() < 15 or len(g) < 5: continue
        if len(S[(S.pid == pid) & (S.team != t)]): continue
        first = min(gl.index(x) for x in g.gid if x in gl)
        missed = len(gl) - first - g.gid.nunique()
        if missed > 0: out.append((pid, g.name.iloc[-1], missed, g.toi.mean(), g.pts.sum() / len(g)))
    return sorted(out, key=lambda r: -r[2] * r[3])


def absences(T, S, Gd, t):
    """regulars (15+ minutes a night) and the starting goalie, out the team's last 3+ games: (pid, name, 'out', games with, missed, first missed date, goalie?)"""
    G = T[T.team == t].sort_values("date").reset_index(drop=True)
    if len(G) < 10: return []
    gl = list(G.gid); out = []
    for X, is_g in ((S, False), (Gd, True)):
        for pid, g in X[X.team == t].groupby("pid"):
            played = set(g.gid); seq = [x in played for x in gl]
            if sum(seq) < 8: continue
            if not is_g and (g.toi.mean() < 17 and g.pts.sum() / len(g) < .6): continue   # a top-six forward, a top-four defenseman, or a point-a-game scorer
            if is_g and g.start.sum() < .5 * sum(seq) or (is_g and sum(seq) < .45 * len(gl)): continue
            if len(X[(X.pid == pid) & (X.team != t) & (X.date >= g.date.max())]): continue
            k = 0
            for v in reversed(seq):
                if v: break
                k += 1
            if 4 <= k <= 20 and sum(seq[-k - 6:-k]) >= 4:
                out.append((pid, g.name.iloc[-1], "out", sum(seq), k, G.date.iloc[len(gl) - k], is_g))
    return out


# ------------------------------------------------------------------------------------------------ writing helpers
def T_(D, t):
    m = D["teams"][t]; full, short = m["n"], m["s"]
    return {"Full": f"The {full}", "full": f"the {full}", "Short": f"The {short}", "short": f"the {short}",
            "place": full[: -len(short)].strip() if full.endswith(short) and len(full) > len(short) else full}


def oname(D, o): return "the " + D["teams"][o]["s"] if o in D["teams"] else "their opponent"


def opp_power(D, o): return (D["teams"].get(o) or {}).get("P", 0.0)


def adj(D, rows):
    return float(np.mean([r.m + opp_power(D, r.opp) for r in rows.itertuples()])) if len(rows) else float("nan")


def nxt(D, t):
    nx = next_games(D, t)
    return ("Next up, with BFS's win chances: " + "; ".join(f"{'vs' if h else 'at'} {oname(D, o)} ({pc(p, 0)})" for o, h, p in nx) + ".") if nx else ""


def learn():
    return {"learn": {"t": "The numbers in this piece, explained", "fold": True, "p": [
        "**Shot share** is a team's share of all shots on goal in its games. It's the closest thing a box score has to puck possession: teams that control the puck generate more shots and allow fewer.",
        "**Shooting percentage (SH%)** and **save percentage (SV%)** are goals per shot and saves per shot against. Added together (times 100) they make **PDO**, which drifts toward 100 for every team "
        "over time; a team far above 100 has usually been lucky, far below, unlucky.",
        "**Goals saved above average (GSAA)** compares a goalie's saves with what a league-average goalie would have saved on the same number of shots. +10 means ten goals kept out that an average goalie lets in.",
        "**Goal components** split a team's goal margin into four parts, in goals a game against an average team: how many shots it takes (and allows), and how well it finishes (and saves). "
        "They add up to the margin on shots, so you can see whether a team wins with process (shots) or percentages (finishing and goaltending), which matters because shots are far more repeatable.",
        "**Plus-minus** is goals for minus goals against while a player is on the ice at even strength or shorthanded. It's noisy and depends heavily on linemates and the goalie behind him, so BFS uses it as one clue, never a verdict."]}}


def comp_text(k, f, L, per, t):
    if k == "Shot volume (for)": return f"they take {n1(f['sf'])} shots a game (league average {n1(L['sf'])}; {ordn(rank(per, t, 'sf')[0])} of {len(per)})"
    if k == "Shot volume (against)": return f"they allow {n1(f['sa'])} shots a game (league average {n1(L['sa'])}; {ordn(rank(per, t, 'sa', False)[0])} of {len(per)})"
    if k == "Finishing (shooting %)": return f"they score on {pc(f['sh'])} of their shots (league {pc(L['sh'])}; {ordn(rank(per, t, 'sh')[0])} of {len(per)})"
    return f"{pc(f['svp'])} of the shots against them are stopped, counting empty nets (league {pc(L['svp'])}; {ordn(rank(per, t, 'svp')[0])} of {len(per)})"


# ------------------------------------------------------------------------------------------------ 1. without
def without_story(D, T, S, Gd, per, L, t, a, names, story, NOW, FAN):
    pid, name0, _, n_with, missed, first_missed, is_g = a
    name = names.get(pid, name0); sur = surname(name); tm = T_(D, t)
    G = T[T.team == t].sort_values("date").reset_index(drop=True)
    if late_box(D, t, G): return None
    played = set((Gd if is_g else S)[((Gd if is_g else S).pid == pid)].gid)
    w_rows = G.iloc[: len(G) - missed]; w_rows = w_rows[w_rows.gid.isin(played)]; x_rows = G.iloc[len(G) - missed:]
    fw, fx = factors(w_rows), factors(x_rows)
    if not fw or not fx: return None
    aw, ax = adj(D, w_rows), adj(D, x_rows); swing = ax - aw; worse = swing < 0
    sid = f"deep-nhl-without-{t}-{pid}-{pd.Timestamp(first_missed).strftime('%Y%m%d')}"
    inj = None
    if FAN:
        q = next((p for p in FAN.get("players") or [] if p.get("n") == name), None); inj = (q or {}).get("inj")
    status = {"OUT": "listed as out", "DAY_TO_DAY": "listed as day-to-day", "INJURY_RESERVE": "on injured reserve"}.get(inj or "", "")
    bl = []
    last = G.date.iloc[len(G) - missed - 1]
    bl.append({"p": f"{name} hasn't played since {nice_date(last)}" + (f", and he is {status}" if status else "") + ". "
                    f"In {plural(len(w_rows), 'game')} with him, {tm['full']} won {fw['w']} and scored {n1(fw['gf'], 2)} goals a game while allowing {n1(fw['ga'], 2)}. "
                    f"In the {plural(missed, 'game')} since, they've won {fx['w']}, with {n1(fx['gf'], 2)} goals for and {n1(fx['ga'], 2)} against a game."})
    pv = shuffle_p([r.m + opp_power(D, r.opp) for r in w_rows.itertuples()], [r.m + opp_power(D, r.opp) for r in x_rows.itertuples()])
    bl.append({"p": pick(sid + "h", "A skater plays a third of the game at most, so when a whole team changes after one leaves, he's only ever part of the reason. How big a part?" if not is_g else
                         "A goalie touches more of a hockey game than anybody. That makes this one easier to measure than most absences.",
                         "Wins and losses over a stretch this short can say almost anything. Shots, percentages and ice time say a bit more.")})
    bl.append({"stats": [["With him", f"{plural(fw['w'], 'win')} in {len(w_rows)}", f"{sg(fw['m'], 2)} goals a game"], ["Without", f"{plural(fx['w'], 'win')} in {len(x_rows)}", f"{sg(fx['m'], 2)} a game"],
                         ["Shot share", f"{pc(fw['share'])} → {pc(fx['share'])}", ""], ["Save %", f"{n1(fw['svp'], 3)} → {n1(fx['svp'], 3)}", ""]]})
    if is_g:
        gw = goalies(Gd, t, L["gsvp"], names, set(w_rows.gid)); me = gw[gw.pid == pid]
        if not len(me): return None
        me = me.iloc[0]
        bl.append({"h": f"What {sur} gives them"})
        bl.append({"p": f"{sur} started {plural(int(me.gs), 'game')} before the absence, with a {n1(me.svp, 3)} save percentage on {int(me.sa)} shots. That's {sg(me.gsaa)} goals saved above average: "
                        + ("one of the better marks among regular starters." if me.gsaa > 4 else "roughly average." if me.gsaa > -3 else "below average, so losing him shouldn't have cost much by itself.")})
        gx = goalies(Gd, t, L["gsvp"], names, set(x_rows.gid))
        if len(gx):
            r0 = gx.iloc[0]
            bl.append({"p": f"Without him, {r0['name']} has started {plural(int(r0.gs), 'game')} with a {n1(r0.svp, 3)} save percentage ({sg(r0.gsaa)} goals saved above average). "
                            f"Over {int(r0.sa)} shots, the gap between the two save percentages is worth about {n1(abs((me.svp - r0.svp) * r0.sa / max(len(x_rows), 1)), 2)} goals a game."})
    else:
        sw = skaters(S, t, set(w_rows.gid), names); me = sw[sw.pid == pid]
        if not len(me): return None
        me = me.iloc[0]
        tg = w_rows.g.sum()
        bl.append({"h": f"What {sur} gives them"})
        bl.append({"p": f"Before the absence, {sur} had {int(me.g)} goals and {int(me.a)} assists in {plural(int(me.gp), 'game')}, playing {n1(me.toi)} minutes a night ({'a top-pair workload' if me.pos == 'D' and me.toi >= 22 else 'top-line minutes' if me.toi >= 19 else 'a regular shift'}). "
                        f"He was in on {pc((me.g + me.a) / max(tg, 1), 0)} of the team's goals in those games, with {int(me.sog)} shots and a {sg(me.pm, 0)} plus-minus."})
    bl.append({"h": "How big is the drop, really?" if worse else "Have they really been fine without him?"})
    oppw = float(np.mean([opp_power(D, o) for o in w_rows.opp])); oppx = float(np.mean([opp_power(D, o) for o in x_rows.opp]))
    bl.append({"p": f"Their opponents without him have averaged {sg(oppx, 2)} in BFS Power (goals a game against an average team), against {sg(oppw, 2)} before. Adjusted for that, their goal margin went from "
                    f"{sg(aw, 2)} to {sg(ax, 2)} a game, a swing of {sg(swing, 2)}. " + (f"Kept up for a full season, that would be worth about {plural(round(abs(swing) * 82 / 6), 'loss' if worse else 'win', 'losses' if worse else 'wins')} (roughly six goals to a win)." if abs(swing) < .7 else
                       f"For scale, the distance between the best and worst team in hockey this season is {n1(max(v['m'] for v in per.values()) - min(v['m'] for v in per.values()))} goals a game, so no team stays this different from itself for long.")})
    if pv: bl.append({"p": f"Could that just be hockey being hockey? We took all {len(w_rows) + missed} of those games, shuffled them, and dealt out random groups of {missed} thousands of times. A gap this big turned up {chance(pv)}. "
                           + (f"That's rare enough to take seriously, though it can't tell you {sur} is the cause." if pv < .05 else "That leans toward something real without proving it." if pv < .15 else
                              f"So on results alone, there's no good evidence that {tm['short']} are a different team without {sur}.")})
    bl.append({"h": "The games"})
    bl.append(table(["Date", "Opponent", "Result", "Shots"], [[nice_date(r.date), ("vs " if r.home else "at ") + D["teams"].get(r.opp, {}).get("s", "-"), f"{'W' if r.m > 0 else 'L'} {int(r.g)}-{int(r.ga)}",
                                                               f"{int(r.sog)}-{int(r.o_sog)}"] for r in x_rows.itertuples()]))
    cw, cx = components(fw, L), components(fx, L)
    ch = sorted(((k, cx[k] - cw[k]) for k in cw), key=lambda r: r[1])
    bl.append({"h": "Where it shows up"})
    bl.append({"chart": {"type": "cbar", "title": f"What changed without {sur}, in goals a game", "d": 2, "rows": [{"k": k, "v": round(float(v), 2)} for k, v in ch],
                         "note": "The four parts of the goal margin: shots taken, shots allowed, finishing and goaltending. Positive got better without him, negative got worse."}})
    k, v = ch[0] if worse else ch[-1]
    expl = {"Shot volume (for)": f"They're taking {n1(fx['sf'])} shots a game without him, against {n1(fw['sf'])} with him.",
            "Shot volume (against)": f"They're allowing {n1(fx['sa'])} shots a game without him, against {n1(fw['sa'])} with him.",
            "Finishing (shooting %)": f"They're scoring on {pc(fx['sh'])} of their shots without him, against {pc(fw['sh'])} with him. Shooting percentage swings a lot over a few games, so some of this is noise.",
            "Goaltending (save %)": f"The save percentage behind them is {n1(fx['svp'], 3)} without him, against {n1(fw['svp'], 3)} with him."}
    if is_g and not k.startswith("Goaltending") and abs(dict(ch)["Goaltending (save %)"]) < abs(v) / 2:
        bl.append({"p": f"Here's the twist: the goaltending has barely changed (worth {sg(dict(ch)['Goaltending (save %)'], 2)} goals a game). {'The drop' if worse else 'The change'} is somewhere else, so it's hard to pin on {sur}."})
    if is_g and k.startswith("Goaltending") and worse: bl.append({"p": f"No mystery here. The goaltending got worse when the goalie changed."})
    bl.append({"p": f"The biggest change is **{k.lower()}**, worth {sg(v, 2)} goals a game. {expl[k]}"
                    + (" Shot counts carry over from month to month far better than percentages do, so of everything here this is the change to take most seriously." if "volume" in k else
                       " That can swing back as fast as it came." if not is_g else "")})
    k2, v2 = ch[1] if worse else ch[-2]
    if abs(v2) >= .1: bl.append({"p": f"Next: {k2.lower()} ({sg(v2, 2)}). {expl[k2]}"})
    bl.append({"p": f"Special teams: {n1(fx['ppg'], 2)} power-play goals a game without him (against {n1(fw['ppg'], 2)}), and {n1(fx['o_ppg'], 2)} allowed on the penalty kill (against {n1(fw['o_ppg'], 2)})."
                    + (" The power play is where his absence shows most." if not is_g and fx["ppg"] < fw["ppg"] - .25 else "")})
    if not is_g:
        sx = skaters(S, t, set(x_rows.gid), names)
        both = sw.merge(sx, on="pid", suffixes=("_w", "_x")); both = both[(both.gp_x >= max(2, missed // 2)) & (both.pid != pid)]
        if len(both):
            both["dtoi"] = both.toi_x - both.toi_w
            top = both.sort_values("dtoi", ascending=False).head(5)
            bl.append({"h": "Who's getting his minutes"})
            bl.append(table(["Player", "Ice time (with → without)", "Points a game", "Plus-minus a game"],
                            [[r.name_w, f"{n1(r.toi_w)} → {n1(r.toi_x)}", f"{n1(r.ppgm_w, 2)} → {n1(r.ppgm_x, 2)}", f"{sg(r.pm_w / r.gp_w, 2)} → {sg(r.pm_x / r.gp_x, 2)}"] for r in top.itertuples()]))
            up = top.iloc[0]
            bl.append({"p": f"{up.name_w} has absorbed the most, up {n1(up.dtoi)} minutes a night, with {n1(up.ppgm_x, 2)} points a game in the bigger role (from {n1(up.ppgm_w, 2)}). "
                            + ("The points have come with it." if up.ppgm_x >= up.ppgm_w else "The points haven't come with the minutes.")})
    ds = fx["share"] - fw["share"]
    bl.append({"h": "How they play now"})
    bl.append({"p": (f"Their share of the shots has hardly moved: {pc(fw['share'])} with him, {pc(fx['share'])} without. " if abs(ds) < .02 else
                     f"Their share of the shots has {'gone up' if ds > 0 else 'dropped'}, from {pc(fw['share'])} to {pc(fx['share'])}. ")
                    + f"They average {n1(fx['hits'])} hits a game now ({n1(fw['hits'])} before) and {n1(fx['pim'])} penalty minutes ({n1(fw['pim'])} before)."})
    cs = sorted(components(per[t], L).items(), key=lambda r: r[1])
    bl.append({"p": f"For the full picture: {tm['short']} are {D['teams'][t]['rec']} and {ordn(D['teams'][t]['rk'])} in BFS Power. " + ends(cs)})
    bl.append({"h": "The good news and the bad news"})
    if worse:
        good_ = ("the drop is in the percentages more than the shots, and percentages are the first thing to come back" if "%" in ch[0][0] and not (is_g and ch[0][0].startswith("Goal")) else
                 "it's one position, and it's fixed the day he returns" if is_g and ch[0][0].startswith("Goal") else
                 (f"{ch[-1][0].lower()} has improved while he's been out ({sg(ch[-1][1], 2)} goals a game)" if ch[-1][1] > .1 else f"the drop is small enough that a couple of good weeks would erase it" if abs(swing) < .4 else "nothing else has fallen apart with it"))
        bad_ = f"at {D['teams'][t]['rec']}, they {'can’t give' if D['teams'][t]['P'] < .3 else 'still have to be careful about giving'} points away while they wait" if "volume" not in ch[0][0] else f"shots don't lie for long, and theirs have {'dried up' if '(for)' in ch[0][0] else 'gone the wrong way'}"
    else:
        good_ = (f"they're still outshooting teams without him ({pc(fx['share'])} of the shots)" if fx["share"] > .505 else "the points are in the bank, however they got there")
        bad_ = (f"they've been outshot in that stretch ({pc(fx['share'])} of the shots), and results usually follow the shots" if fx["share"] < .495 else "a good stretch without him doesn't mean they're better off without him")
    bl.append({"p": f"**The good:** {good_}."}); bl.append({"p": f"**The bad:** {bad_}."})
    nl = nxt(D, t)
    if nl: bl.append({"h": "What comes next"}); bl.append({"p": nl})
    bl.append({"h": "Bottom line"})
    bl.append({"p": ((f"They've been worse without {sur}, mostly because of {ch[0][0].lower()}. " if pv is None or pv < .15 else f"They've been worse without {sur}, but not by enough to say he's the reason. ")
                     + ("If it keeps up, it will cost them in the standings." if abs(swing) >= .4 else "It's a small drop.")) if worse else
                    f"{tm['Short']} have held up without {sur}." + (" The shots back it up." if fx["share"] >= fw["share"] - .01 and fx["share"] > .49 else " The shots are less convincing than the results.")})
    bl.append(learn())
    title = (pick(sid + "t", f"{tm['Short']} without {name}: where the goals went", f"What's changed for {tm['short']} since {name} went out") if worse else
             pick(sid + "t", f"{tm['Short']} have held up without {name}. Here's how", f"How {tm['short']} have survived without {name}"))
    dek = f"{fw['w']} wins in {len(w_rows)} games with him, {fx['w']} in {len(x_rows)} without. Shots, finishing, goaltending, special teams and who's taken his minutes."
    s = story(sid, "nhl", "deep", title, dek, bl, team=t, sub="without")
    imp = (me.svp * 0 + 2.0) if is_g else (me.toi / 20) * (1 + me.ppgm)
    s["score"] = abs(swing) * min(1, missed / 6) ** .5 * imp * 3 * (1 if worse else (.6 if missed >= 6 else 0))
    return s


def pdo_txt(k):
    """what became of past teams with a PDO this far from 100 after 35 games (research/what_lasts.py)"""
    q = (LASTS.get("nhl") or {}).get("after35")
    if not q: return ""
    g = q[k]
    return (f"There's a track record for this: {g[0]} teams since 2011-12 had a PDO {'above 101.2' if k == 'hi' else 'below 98.8'} after 35 games. They averaged {g[1]} to that point and {g[2]} the rest of the way, and their goal margin went from {sg(g[3], 2)} a game to {sg(g[4], 2)}.")


def shots_txt(k):
    """what became of past teams whose results ran ahead of (or behind) their shots after 35 games"""
    q = (LASTS.get("nhl") or {}).get("after35")
    if not q: return ""
    g = q[k]
    return (f"We looked for teams like this in the past: {g[0]} since 2011-12 were getting much {'better' if k == 'over' else 'worse'} results than their shots deserved after 35 games. Their goal margin was {sg(g[3], 2)} a game at that point and {sg(g[4], 2)} the rest of the way.")


# ------------------------------------------------------------------------------------------------ 2. diagnosis
def diagnosis_story(D, T, S, Gd, per, L, t, names, story, NOW, mode):
    tm = T_(D, t); m = D["teams"][t]; f = per[t]; good = mode == "good"
    G = T[T.team == t].sort_values("date").reset_index(drop=True)
    if len(G) < 12: return None
    N = len(per); sid = f"deep-nhl-diag-{t}-{NOW.strftime('%Y%m%d')}"
    l10 = factors(G.tail(10))
    rgf = rank(per, t, "gf")[0]; rga = rank(per, t, "ga", False)[0]; rsh = rank(per, t, "share")[0]
    bl = [{"p": f"{tm['Full']} are {m['rec']} (wins, losses, overtime losses), {sg(m['mov'], 2)} goals a game, and {ordn(m['rk'])} in BFS Power. Their last ten: {m['l10']}."},
          {"p": pick(sid + "h", (f"A hockey team can play badly and win for two months, or play well and lose, so the record isn't much of a starting point. The better one is to separate what {tm['short']} control, mostly shots and penalties, "
                                 "from what swings on its own, mostly shooting and save percentages.") if not good else
                                (f"Plenty of hockey teams look great for two months on hot goaltending and then fade. Are {tm['short']} one of them?"),
                     f"{len(G)} games in, there's enough to sort {'the bad luck from the bad hockey' if not good else 'the good luck from the good hockey'}.")},
          {"stats": [["Goals for", n1(f["gf"], 2), f"{ordn(rgf)} of {N}"], ["Goals against", n1(f["ga"], 2), f"{ordn(rga)} of {N}"], ["Shot share", pc(f["share"]), f"{ordn(rsh)} of {N}"],
                     ["PDO", n1(f["pdo"]), "luck gauge (100 is average)"]]}]
    hist = m.get("hist") or []
    if len(hist) >= 4:
        pts_ = to_now(hist, D, m["P"])
        hi_ = max(pts_, key=lambda h: h[1]); lo_ = min(pts_, key=lambda h: h[1])
        bl.append({"h": "How they got here"})
        bl.append({"chart": {"type": "line", "title": f"{D['teams'][t]['s']}: BFS Power through the season", "y": "goals a game vs an average team",
                             "series": [{"name": D["teams"][t]["s"], "color": "#" + (D["teams"][t].get("c") or "888888"), "pts": pts_}]}})
        home = G[G.home]; road = G[~G.home]; gd_ = G[G.opp.map(lambda o: opp_power(D, o) > 0)]; bd_ = G[~G.gid.isin(set(gd_.gid))]
        wl = lambda g: f"{int((g.m > 0).sum())} wins in {len(g)}"
        bl.append({"p": f"Their BFS Power peaked at {sg(hi_[1], 2)} on {nice_date(hi_[0])} and bottomed out at {sg(lo_[1], 2)} on {nice_date(lo_[0])}. "
                        f"At home: {wl(home)} ({sg(home.m.mean(), 2)} a game). On the road: {wl(road)} ({sg(road.m.mean(), 2)}). Against above-average teams: {wl(gd_)}; against the rest: {wl(bd_)}."})
    bl.append({"h": "Process or percentages?"})
    comp = components(f, L); srt = sorted(comp.items(), key=lambda r: r[1])
    bl.append({"chart": {"type": "cbar", "title": f"{tm['place']}: where the goal margin comes from, goals a game vs an average team", "d": 2,
                         "rows": [{"k": k, "v": round(float(v), 2)} for k, v in comp.items()], "note": "Shots for and against are the process; finishing and goaltending are the percentages. Positive helps."}})
    proc = comp["Shot volume (for)"] + comp["Shot volume (against)"]; perc = comp["Finishing (shooting %)"] + comp["Goaltending (save %)"]
    bl.append({"p": f"Add the four up and you get {sg(proc + perc, 2)} goals a game against an average team: {sg(proc, 2)} from shots (the process) and {sg(perc, 2)} from percentages. "
                    + (("They lose the shot battle and the percentages too, so there's no hidden good team in here." if proc < 0 and perc < 0 else
                        "The shots are fine. The percentages are what's sinking them, and those tend to come back on their own." if proc >= 0 and perc < 0 else
                        "The percentages are actually helping. They're losing because they get outshot, and that's the kind of problem that stays." if proc < 0 else
                        "Both are positive for the season, so whatever is wrong is recent.") if not good else
                       ("They're ahead on both, which is what the best teams look like." if proc > 0 and perc > 0 else
                        "They win the shot battle, and that's the part that lasts." if proc > perc else
                        "The percentages are doing most of the work, and those are harder to keep."))})
    for k, v in (srt[:2] if not good else srt[::-1][:2]):
        if abs(v) >= .08: bl.append({"p": f"**{k}** ({sg(v, 2)} a game): {comp_text(k, f, L, per, t)}."})
    # goalies
    gg = goalies(Gd, t, L["gsvp"], names)
    if len(gg):
        bl.append({"h": "Is it the goalie?" if not good else "How much is the goalie?"})
        bl.append(table(["Goalie", "Starts", "Record", "Save %", "Even-strength SV%", "Saved above avg"],
                        [[r.name, int(r.gs), f"{r.w}-{r.l}-{r.o}", n1(r.svp, 3), n1(r.es_sv / r.es_sa, 3) if r.es_sa else "-", sg(r.gsaa)] for r in gg.head(3).itertuples()]))
        g0 = gg.iloc[0]
        lg_es = Gd.es_sv.sum() / max(Gd.es_sa.sum(), 1)
        bl.append({"p": f"{g0['name']} has carried most of the load. His {n1(g0.svp, 3)} save percentage is {sg(g0.gsaa)} goals against an average goalie on the same shots"
                        + (f", and at even strength, where special teams don't muddy it, he's at {n1(g0.es_sv / g0.es_sa, 3)} against a league average of {n1(lg_es, 3)}." if g0.es_sa else ".")
                        + (" He has won them games." if g0.gsaa >= 6 else " He has cost them games." if g0.gsaa <= -6 else " That's an average starter's season, so he's not the story either way.")})
    # skaters
    sk = skaters(S, t, names=names)
    reg = sk[(sk.gp >= max(6, .4 * len(G))) & (sk.toi >= 12)]
    if len(reg):
        bl.append({"h": "Is it a player problem?" if not good else "Who's driving it"})
        top = reg.sort_values("pts", ascending=False).head(8)
        bl.append(table(["Skater", "GP", "TOI", "G", "A", "Pts", "+/-", "Shots"], [[r.name, int(r.gp), n1(r.toi), int(r.g), int(r.a), int(r.pts), sg(r.pm, 0), int(r.sog)] for r in top.itertuples()]))
        lg_sh = L["sh"]
        hot = reg[(reg.sog >= 40)].sort_values("shp")
        txt = f"The scoring leader is {top.iloc[0]['name']} with {int(top.iloc[0].pts)} points in {int(top.iloc[0].gp)} games. "
        if len(hot):
            c0, h0 = hot.iloc[0], hot.iloc[-1]
            if c0.shp < lg_sh - .03: txt += f"{c0['name']} is shooting {pc(c0.shp)} on {int(c0.sog)} shots, well under the league's {pc(lg_sh)}; at an average rate he'd have about {round(c0.sog * lg_sh - c0.g)} more goals, and slumps like that usually end on their own. "
            if h0.shp > lg_sh + .06: txt += f"{h0['name']} is shooting {pc(h0.shp)} on {int(h0.sog)} shots, a pace that rarely holds. "
        bl.append({"p": txt.strip()})
        heavy = reg[reg.toi >= 17]
        if len(heavy) >= 3:
            lo = heavy.sort_values("pm").iloc[0]; hi_ = heavy.sort_values("pm").iloc[-1]
            bl.append({"p": f"Among the heavy-minute players, {hi_['name']} has the best plus-minus ({sg(hi_.pm, 0)}) and {lo['name']} the worst ({sg(lo.pm, 0)}). "
                            "Plus-minus depends on linemates and the goalie as much as the player, so don't hang anyone on it" + (", though a gap this wide is hard to ignore." if hi_.pm - lo.pm >= 15 else ".")})
    # coach
    bl.append({"h": "Is it the coach?" if not good else "How much credit does the coach get?"})
    flags, fine = [], []
    rp = rank(per, t, "pim", False)[0]; rpp = rank(per, t, "ppg")[0]; rpk = rank(per, t, "o_ppg", False)[0]; rfo = rank(per, t, "fo")[0]
    if rp > N * .75: flags.append(f"they take a lot of penalties ({n1(f['pim'])} penalty minutes a game, {ordn(rp)} of {N})")
    elif rp <= N * .25: fine.append(f"they stay out of the box ({ordn(rp)} of {N} in penalty minutes)")
    if rpp > N * .75: flags.append(f"the power play is producing just {n1(f['ppg'], 2)} goals a game ({ordn(rpp)} of {N})")
    elif rpp <= N * .25: fine.append(f"the power play is productive ({n1(f['ppg'], 2)} goals a game, {ordn(rpp)} of {N})")
    if rpk > N * .75: flags.append(f"the penalty kill allows {n1(f['o_ppg'], 2)} power-play goals a game ({ordn(rpk)} of {N})")
    elif rpk <= N * .25: fine.append(f"the penalty kill is stingy ({ordn(rpk)} of {N})")
    if rsh > N * .75: flags.append(f"they're {ordn(rsh)} of {N} in shot share")
    elif rsh <= N * .25: fine.append(f"they control the shot count ({ordn(rsh)} of {N})")
    one = G[G.m.abs() == 1]; ow = int((one.m > 0).sum())
    bl.append({"p": "Nobody can grade line matchups from a box score. What it does show is the part of the game coaches spend the most practice time on: special teams, staying out of the box, "
                    "and whether the team gets more shots than it gives up. " + ("The red flags: " + "; ".join(flags) + ". " if flags else "") + (("In the staff's favor: " if flags else "The evidence is good: ") + "; ".join(fine) + ". " if fine else "")
                    + f"They're {rec(ow, len(one) - ow)} in one-goal games, which is mostly luck in hockey."})
    v_ = ("there's a case against them, since these are the parts of the game that get coached the most." if len(flags) >= 2 else "a partial case." if flags else "not the main problem.") if not good else \
         ("they deserve credit. This team wins the parts of the game that get coached the most." if len(fine) >= 2 else "solid. Nothing here is holding the roster back.")
    bl.append({"p": "Verdict on the staff: " + v_})
    # health + luck
    gl = games_lost(T, S, t); tot = sum(x[2] for x in gl)
    bl.append({"h": "Health and luck"})
    txt = (f"Regulars have missed {plural(tot, 'game')}; the biggest absences are " + "; ".join(f"{names.get(x[0], x[1])} ({plural(x[2], 'game')}, {n1(x[3])} minutes a night)" for x in gl[:3]) + ". " if gl else "Their regulars have barely missed a game. ")
    txt += f"Their PDO is {n1(f['pdo'])}: " + ("well below 100, so they've been unlucky, and some of it should come back. " + pdo_txt("lo") if f["pdo"] < 98.8 else
                                                 "well above 100, so the bounces have been going their way. " + pdo_txt("hi") if f["pdo"] > 101.2 else "close to 100, so luck isn't the story.")
    bl.append({"p": txt})
    bl.append({"h": "What's working" if not good else "What isn't"})
    oth = []
    if not good:
        if srt[-1][1] > .08: oth.append(f"{srt[-1][0].lower()} is a strength ({sg(srt[-1][1], 2)} goals a game)")
        if len(reg):
            best = reg.sort_values("ppgm", ascending=False).iloc[0]
            oth.append(f"{best['name']} is producing {n1(best.ppgm, 2)} points a game")
        if f["pdo"] < 98.8: oth.append("the percentages should turn their way")
        if rpp <= N / 3: oth.append(f"the power play is {ordn(rpp)} of {N}")
        bl.append({"p": ("Not everything is broken: " + "; ".join(oth) + "." if oth else "Not much, on these numbers.")})
        bl.append({"h": "What would change things"})
        fx_ = [f"fix {srt[0][0].lower()}, the biggest leak at {sg(srt[0][1], 2)} goals a game"]
        if len(gg) > 1 and gg.iloc[0].gsaa < -4 and gg.iloc[1].gs >= 3 and gg.iloc[1].svp > gg.iloc[0].svp: fx_.append(f"give {gg.iloc[1]['name']} more starts ({n1(gg.iloc[1].svp, 3)} against {n1(gg.iloc[0].svp, 3)})")
        if rpk > N * .75: fx_.append("fix the penalty kill")
        if rp > N * .75: fx_.append("take fewer penalties")
        if tot >= 20: fx_.append("get healthy")
        bl.append({"p": "In order of impact: " + "; ".join(f"**{i + 1}.** {x}" for i, x in enumerate(fx_[:4])) + "."})
    else:
        if srt[0][1] < -.08: oth.append(f"{srt[0][0].lower()} is a weakness ({sg(srt[0][1], 2)} goals a game)")
        if rpk > N * .6: oth.append(f"the penalty kill is only {ordn(rpk)} of {N}")
        if rp > N * .6: oth.append(f"they take a lot of penalties ({ordn(rp)} of {N})")
        bl.append({"p": ("Even good teams have holes. Here: " + "; ".join(oth) + "." if oth else "Very little. No weak unit, no weak percentage.")})
    # verdict
    bl.append({"h": "The verdict" if not good else "So, how real is it?"})
    if not good:
        parts = [(k.lower(), -v, f"{sg(v, 2)} goals a game") for k, v in srt if v < -.08]
        if tot >= 20: parts.append(("injuries", min(tot / 40, .5), f"{tot} games lost"))
        if len(flags) >= 2: parts.append(("coaching and structure", .2, "; ".join(x.split(" (")[0] for x in flags[:2])))
        parts.sort(key=lambda r: -r[1])
        bl.append({"p": "Splitting the blame, biggest share first: " + "; ".join(f"**{cap(p[0])}** ({p[2]})" for p in parts[:4]) + "." if parts else "There's no single big culprit; it's a lot of small things."})
        bl.append({"p": ("The good sign is that the biggest problem is finishing, and shooting percentage tends to come back toward average. The team is probably better than its record." if srt[0][0].startswith("Finishing") else
                         "The biggest problem is in net. Save percentage is part skill and part luck, so some of it should come back on its own, but a goalie problem is also the one a team can fix with a single move." if srt[0][0].startswith("Goaltending") else
                         "The biggest problem is the shot count, and that one doesn’t fix itself.")})
    else:
        risks = []
        if f["pdo"] > 101.2: risks.append(f"a {n1(f['pdo'])} PDO says the bounces have helped")
        if len(gg) and gg.iloc[0].gsaa >= 8: risks.append(f"they lean on {gg.iloc[0]['name']}'s {sg(gg.iloc[0].gsaa)} goals saved above average")
        if rsh > N / 2: risks.append(f"they're only {ordn(rsh)} in shot share")
        bl.append({"p": ("What could derail it: " + "; ".join(risks) + "." if risks else "None of the usual warning signs are here. They win the shot battle, and the percentages aren't inflated.")})
    nl = nxt(D, t)
    if nl: bl.append({"p": nl})
    bl.append(learn())
    title = (pick(sid + "t", f"What's actually wrong with {tm['short']}? A full diagnosis", f"Why {tm['short']} are {m['rec']}: shots, goalies, skaters, coaching or luck?") if not good else
             pick(sid + "t", f"How {tm['short']} got this good, and whether it lasts", f"Inside {tm['short']} at {m['rec']}: what's real and what isn't"))
    dek = "Process vs percentages, the goalies, the skaters, the coaching evidence and luck, with a verdict on who's to blame." if not good else "Process vs percentages, the goalies, the skaters and the risks."
    return story(sid, "nhl", "deep", title, dek, bl, team=t, sub="diagnosis")


# ------------------------------------------------------------------------------------------------ 3. hidden
def shooters(S, t, L, names, n=2):
    """the team's skaters furthest from the league shooting percentage, both ways (50+ shots)"""
    sk = skaters(S, t, names=names); sk = sk[sk.sog >= 50]
    if not len(sk): return [], []
    sk["xg"] = sk.sog * L["sh"]; sk["d"] = sk.g - sk.xg
    return list(sk.sort_values("d", ascending=False).head(n).itertuples()), list(sk.sort_values("d").head(n).itertuples())


def hidden_story(D, T, S, Gd, per, L, names, story, NOW, used, skip=()):
    """the most extreme of: PDO (luck), a goalie's goals saved above average, shot share against the standings, the power play, the penalty kill"""
    cands = []
    def zs(key, kind, high_only=False):
        v = np.array([p[key] for p in per.values()]); mu, sd = v.mean(), v.std()
        for t, p in per.items():
            if t in skip or D["teams"].get(t, {}).get("gp", 0) < 12: continue
            z = (p[key] - mu) / sd if sd else 0
            cands.append((abs(z), kind, t, p[key], mu, sd, z > 0))
    zs("pdo", "pdo"); zs("ppg", "pp"); zs("o_ppg", "pk")
    ptp = {t: (D["teams"][t]["w"] * 2 + D["teams"][t].get("otl", 0)) / max(2 * D["teams"][t]["gp"], 1) for t in per if t in D["teams"]}
    xs = np.array([per[t]["share"] for t in ptp]); ys = np.array([ptp[t] for t in ptp]); b = np.polyfit(xs, ys, 1)
    res = {t: ptp[t] - (b[0] * per[t]["share"] + b[1]) for t in ptp}; rs = float(np.std(list(res.values())))
    for t, r in res.items():
        if t not in skip: cands.append((abs(r) / rs, "mismatch", t, r, 0.0, rs, r > 0))
    gs = pd.concat([goalies(Gd, t, L["gsvp"], names).assign(team=t) for t in per], ignore_index=True)
    gs = gs[gs.gs >= 10]
    if len(gs) > 5:
        mu, sd = gs.gsaa.mean(), gs.gsaa.std()
        for r in gs.itertuples():
            if r.team not in skip: cands.append((abs(r.gsaa - mu) / sd, "goalie", r.team, r.gsaa, mu, sd, r.gsaa > mu, r))
    kinds_recent = {u[:-2] for u in used if u.endswith("-k")}
    cands = [c for c in cands if f"{c[1]}-{c[2]}" not in used and c[1] not in kinds_recent]
    if not cands: return None
    c = max(cands, key=lambda c: c[0])
    if c[0] < 1.8: return None
    z, kind, t, x, mu, sd, hi = c[0], c[1], c[2], c[3], c[4], c[5], c[6]
    tm = T_(D, t); f = per[t]; m = D["teams"][t]; N = len(per)
    G = T[T.team == t].sort_values("date")
    sid = f"deep-nhl-hidden-{kind}-{t}-{NOW.strftime('%Y%m%d')}"
    bl = []
    shp = lambda: rank(per, t, "share")[0]
    if kind in ("pdo", "mismatch"):
        if kind == "pdo":
            bl.append({"p": f"{tm['Full']} have a PDO of {n1(x)}, {'the highest' if hi and rank(per, t, 'pdo')[0] == 1 else 'the lowest' if not hi and rank(per, t, 'pdo', False)[0] == 1 else 'one of the most extreme'} in the league. "
                            f"They're {m['rec']}."})
            bl.append({"p": "PDO is shooting percentage plus save percentage, and it works as a luck gauge. Every goal helps one team's number and hurts another's, so the league as a whole always averages 100, and most teams drift back toward it. " + pdo_txt("hi" if hi else "lo")})
        else:
            bl.append({"p": f"{tm['Full']} have {pc(f['share'])} of the shots in their games ({ordn(shp())} of {N}) and a {m['rec']} record. Based on how shot share and points line up across the league this season, "
                            f"that's about {n1(100 * abs(x), 0)} percentage points of points percentage {'better' if hi else 'worse'} than a team that shoots like this usually gets."})
            bl.append({"p": f"Which one should you believe? Shot share holds up better than anything else we've tested in hockey: over {LN('nhl') or 12} seasons, a team's first half and second half have a correlation of {f2(LR('nhl', 'share') or 0)}, against {f2(LR('nhl', 'pdo') or 0)} for PDO. " + shots_txt("over" if hi else "under")})
        bl.append({"stats": [["Shooting %", pc(f["sh"]), f"league {pc(L['sh'])}"], ["Save %", n1(f["svp"], 3), f"league {n1(L['svp'], 3)}"], ["Shot share", pc(f["share"]), f"{ordn(shp())} of {N}"],
                             ["PDO", n1(f["pdo"]), "100 is average"]]})
        gx = (f["sh"] - L["sh"]) * f["sf"] + (f["svp"] - L["svp"]) * f["sa"]
        bl.append({"h": "What the luck is worth"})
        bl.append({"p": f"Turn it into goals. At league-average shooting and save percentages, {tm['short']} would be {sg(f['gsm'] - gx, 2)} goals a game on shots instead of {sg(f['gsm'], 2)}. "
                        f"Over {m['gp']} games that's about {round(abs(gx) * m['gp'])} goals, and at roughly six goals a win, around {round(abs(gx) * m['gp'] / 6)} wins {'they owe to the bounces' if gx > 0 else 'the bounces have cost them'}."})
        sh_part = (f["sh"] - L["sh"]) * f["sf"]; sv_part = (f["svp"] - L["svp"]) * f["sa"]
        bl.append({"p": f"Split in two: {sg(sh_part, 2)} goals a game from shooting and {sg(sv_part, 2)} from goaltending. "
                        + ("Most of it is at the shooting end." if abs(sh_part) > abs(sv_part) else
                           "Most of it is in net, which is part goalie and part luck.")})
        hot, cold = shooters(S, t, L, names)
        if hot or cold:
            bl.append({"h": "Who's running hot and cold"})
            txt = []
            if hot and hot[0].d > 2: txt.append("Running hot: " + "; ".join(f"{r.name} ({int(r.g)} goals on {int(r.sog)} shots, {pc(r.shp)}; an average shooter would have about {round(r.xg)})" for r in hot if r.d > 2))
            if cold and cold[0].d < -2: txt.append("Running cold: " + "; ".join(f"{r.name} ({int(r.g)} goals on {int(r.sog)} shots, {pc(r.shp)}; an average shooter would have about {round(r.xg)})" for r in cold if r.d < -2))
            if txt: bl.append({"p": ". ".join(txt) + ". One player's shooting percentage swings even more than a team's, so expect these to drift back" + (", though the best finishers stay above average every year." if hot and hot[0].d > 8 else ".")})
        gg = goalies(Gd, t, L["gsvp"], names)
        if len(gg):
            g0 = gg.iloc[0]
            bl.append({"p": f"In net, {g0['name']} has a {n1(g0.svp, 3)} save percentage over {int(g0.gs)} starts ({sg(g0.gsaa)} goals saved above average)."})
        bl.append({"h": "The part that isn't luck"})
        bl.append({"p": f"The shot count is what to trust: {pc(f['share'])}, {ordn(shp())} of {N}. They take {n1(f['sf'])} shots a game and allow {n1(f['sa'])}. "
                        + ("They control play too, so even after the luck fades they should stay good." if f["share"] > .51 and gx > 0 else
                           "They're getting outshot, so when the luck fades, so will the results." if gx > 0 else
                           "They control play, so they're better than their record, and the results should follow." if f["share"] > .5 else
                           "They're also getting outshot, so the bad luck is only part of the story.")})
        cr = float(np.corrcoef([per[k]["pdo"] for k in ptp], [ptp[k] for k in ptp])[0, 1])
        bl.append({"h": "Does it matter?"})
        bl.append({"p": f"This season, PDO's correlation with points percentage across the league is {n1(cr, 2)}: over a few months, luck moves the standings a lot."})
    elif kind == "goalie":
        r = c[7]
        bl.append({"p": f"{r.name} has saved {sg(r.gsaa)} goals compared with what an average goalie would have on the same {int(r.sa)} shots. That's {'the most' if hi else 'the fewest'} among the league's regular starters."})
        bl.append({"p": ("Everyone knows a hot goalie wins games. Here's a way to count how many. " if hi else "When a goalie struggles, everyone in front of him looks worse than he's played. ")
                        + f"In {int(r.gs)} starts his record is {r.w}-{r.l}-{r.o} with a {n1(r.svp, 3)} save percentage; the league is at {n1(L['gsvp'], 3)}."})
        es = r.es_sv / r.es_sa if r.es_sa else float("nan"); lg_es = Gd.es_sv.sum() / max(Gd.es_sa.sum(), 1)
        pk = r.pk_sv / r.pk_sa if r.pk_sa else float("nan"); lg_pk = Gd.pk_sv.sum() / max(Gd.pk_sa.sum(), 1)
        bl.append({"stats": [["Save %", n1(r.svp, 3), f"league {n1(L['gsvp'], 3)}"], ["Even strength", n1(es, 3), f"league {n1(lg_es, 3)}"], ["On the penalty kill", n1(pk, 3), f"league {n1(lg_pk, 3)}"],
                             ["Saved above avg", sg(r.gsaa), f"{int(r.sa)} shots"]]})
        bl.append({"p": "Even strength is the fairest comparison between goalies, because power-play shots are harder to stop and some teams face far more of them. "
                        + (f"His {n1(es, 3)} at even strength is {'above' if es > lg_es else 'below'} the league's {n1(lg_es, 3)}, " if not math.isnan(es) else "")
                        + ("so this isn't only about special teams." if (es > lg_es) == hi else "which suggests special teams explain part of the overall number.")})
        st = Gd[(Gd.pid == r.pid) & Gd.start].sort_values("date")
        if len(st) >= 6:
            st = st.assign(svp=st.sv / st.sa.where(st.sa > 0))
            qs = int(((st.svp >= L["gsvp"]) | ((st.sa <= 20) & (st.svp >= .885))).sum())
            bl.append({"h": "Start by start"})
            bl.append({"p": f"{qs} of his {len(st)} starts have been quality starts (a save percentage at or above the league average, or .885 on a light night of 20 shots or fewer). "
                            f"His best: {int(st.svp.idxmax() == st.svp.idxmax()) and int(st.loc[st.svp.idxmax(), 'sv'])} saves on {int(st.loc[st.svp.idxmax(), 'sa'])} shots on {nice_date(st.loc[st.svp.idxmax(), 'date'])}. "
                            f"His roughest: {int(st.loc[st.svp.idxmin(), 'ga'])} goals on {int(st.loc[st.svp.idxmin(), 'sa'])} shots on {nice_date(st.loc[st.svp.idxmin(), 'date'])}."})
            last = st.tail(5)
            bl.append(table(["Date", "Shots", "Saves", "Goals", "Save %"], [[nice_date(q.date), int(q.sa), int(q.sv), int(q.ga), n1(q.svp, 3)] for q in last.itertuples()]))
        bl.append({"h": "What it's meant for the team"})
        bl.append({"p": f"{tm['Full']} are {m['rec']}. At an average goalie's save percentage, they'd have allowed about {round(abs(r.gsaa))} {'more' if hi else 'fewer'} goals. At roughly six goals a win, "
                        f"he's {'won' if hi else 'cost'} them about {round(abs(r.gsaa) / 6)} games by himself. The skaters in front of him allow {n1(f['sa'])} shots a game, {ordn(rank(per, t, 'sa', False)[0])} of {N}: "
                        + ("a heavy workload, so he's had plenty of chances to steal games." if rank(per, t, 'sa', False)[0] > N / 2 and hi else
                           "a light workload, so the team defense is doing its part." if hi else
                           "a heavy workload, which makes his job harder, though even-strength save percentage accounts for some of that." if rank(per, t, 'sa', False)[0] > N / 2 else
                           "not many, so the struggles aren't about volume.")})
        bk = goalies(Gd, t, L["gsvp"], names); bk = bk[bk.pid != r.pid]
        if len(bk) and bk.iloc[0].gs >= 3:
            b0 = bk.iloc[0]
            bl.append({"p": f"His backup, {b0['name']}, is at {n1(b0.svp, 3)} in {int(b0.gs)} starts ({sg(b0.gsaa)} saved above average)" + (", so the gap between them is real." if abs(b0.svp - r.svp) > .015 else ", which suggests the team in front matters as much as the goalie.")})
    elif kind in ("pp", "pk"):
        key = "ppg" if kind == "pp" else "o_ppg"
        good = (hi and kind == "pp") or (not hi and kind == "pk")
        rk_ = rank(per, t, key, kind == "pp")[0]
        rr = rk_ if good else N + 1 - rk_
        bl.append({"p": (f"{tm['Full']} score {n1(x, 2)} power-play goals a game" if kind == "pp" else f"{tm['Full']} allow {n1(x, 2)} power-play goals a game")
                        + f", {('the best' if good else 'the worst') if rr == 1 else ordn(rr) + ('-best' if good else '-worst')} in the league (average {n1(mu, 2)})."})
        bl.append({"p": f"Across the league, {pc(L['ppg'] / L['gf'], 0)} of all goals this season have come on the power play. That's enough for special teams to decide a season, and it's also a number to be careful with: over {LN('nhl') or 12} seasons, the correlation between a team's first half and second half "
                        f"is only {f2(LR('nhl', 'ppg' if kind == 'pp' else 'o_ppg') or 0)} for power-play goals {'scored' if kind == 'pp' else 'allowed'}."})
        # shots with the man advantage (from the goalies' shorthanded shots faced)
        opp_pk = Gd[Gd.gid.isin(set(G.gid)) & (Gd.team != t)].pk_sa.sum() / len(G); own_pk = Gd[Gd.gid.isin(set(G.gid)) & (Gd.team == t)].pk_sa.sum() / len(G)
        lg_pk_sa = Gd.pk_sa.sum() / max(Gd.gid.nunique() * 2, 1)
        bl.append({"p": (f"Volume or finish? They put {n1(opp_pk)} shots a game on goal with the man advantage (league average {n1(lg_pk_sa)}), and score on "
                         f"{pc(G.ppg.sum() / max(opp_pk * len(G), 1))} of them." if kind == "pp" else
                         f"Volume or goaltending? They allow {n1(own_pk)} shots a game while shorthanded (league average {n1(lg_pk_sa)}), and opponents score on "
                         f"{pc(G.o_ppg.sum() / max(own_pk * len(G), 1))} of them.")
                        + (" The number of shots is the bigger part of it." if (kind == "pp" and abs(opp_pk - lg_pk_sa) > .8) or (kind == "pk" and abs(own_pk - lg_pk_sa) > .8) else " So it's about finishing more than the number of shots, and finishing swings.")})
        l10 = G.tail(10)
        bl.append({"p": f"Over their last ten games: {int(l10.ppg.sum())} power-play goals scored and {int(l10.o_ppg.sum())} allowed, against {int(G.ppg.sum())} and {int(G.o_ppg.sum())} over all {len(G)}."})
        sk = skaters(S, t, names=names)
        if kind == "pp" and len(sk):
            ppl = sk.sort_values("ppg", ascending=False).head(3)
            bl.append({"p": "The power-play goal scorers: " + "; ".join(f"{q.name} ({int(q.ppg)})" for q in ppl.itertuples()) + f". As a team they've scored {int(G.ppg.sum())} power-play goals in {len(G)} games."})
        if kind == "pk":
            gg = goalies(Gd, t, L["gsvp"], names); lg_pk = Gd.pk_sv.sum() / max(Gd.pk_sa.sum(), 1)
            if len(gg):
                g0 = gg.iloc[0]
                bl.append({"p": f"Shorthanded, {g0['name']} has stopped {n1(g0.pk_sv / g0.pk_sa, 3) if g0.pk_sa else '-'} of the shots he's faced (league {n1(lg_pk, 3)}), so "
                                + (("the goalie is part of the problem." if g0.pk_sa and g0.pk_sv / g0.pk_sa < lg_pk - .02 else "the goalie isn't the main problem.") if hi else ("the goalie is a big part of why it works." if g0.pk_sa and g0.pk_sv / g0.pk_sa > lg_pk + .015 else "it isn't just the goalie."))})
        bl.append({"p": f"The other side of special teams is discipline: they take {n1(f['pim'])} penalty minutes a game ({ordn(rank(per, t, 'pim', False)[0])} of {N}), and draw {n1(f['o_pim'])}."
                        + (" Fewer penalties means fewer chances for the opponent's power play, and that's on the players and the staff." if kind == "pk" and f["pim"] > L["pim"] else "")})
        sw = (f["ppg"] - f["o_ppg"]) - (L["ppg"] - L["o_ppg"])
        bl.append({"h": "What it's worth"})
        bl.append({"p": f"Their special-teams goal margin is {sg(f['ppg'] - f['o_ppg'], 2)} a game, against a league average of {sg(L['ppg'] - L['o_ppg'], 2)}. That's {sg(sw, 2)} goals a game, about {round(abs(sw) * m['gp'])} goals so far this season, "
                        f"or roughly {round(abs(sw) * m['gp'] / 6)} wins {'gained' if sw > 0 else 'lost'}."})
        cr = float(np.corrcoef([p[key] for p in per.values()], [ptp.get(k, .5) for k in per])[0, 1])
        bl.append({"h": "Does it matter?"})
        bl.append({"p": f"Across the league this season, {'power-play scoring' if kind == 'pp' else 'power-play goals allowed'} has a correlation of {n1(cr, 2)} with points percentage. "
                        + ("It's one of the clearer links between a single area and winning." if abs(cr) >= .4 else "It matters, but plenty of teams win in spite of their special teams.")})
    comp = components(f, L); cs = sorted(comp.items(), key=lambda r: r[1])
    bl.append({"p": f"For the full picture: {tm['short']} are {m['rec']}, {ordn(m['rk'])} in BFS Power, scoring {n1(f['gf'], 2)} goals a game ({ordn(rank(per, t, 'gf')[0])} of {N}) and allowing {n1(f['ga'], 2)} "
                    f"({ordn(rank(per, t, 'ga', False)[0])} of {N}). " + ends(cs)})
    bl.append({"h": "How it compares"})
    if kind == "goalie":
        top = gs.sort_values("gsaa", ascending=not hi).head(5)
        bl.append(table(["Rank", "Goalie", "Team", "Saved above avg"], [[str(i + 1), q.name, D["teams"][q.team]["ab"], sg(q.gsaa)] for i, q in enumerate(top.itertuples())]))
    else:
        key_ = "res" if kind == "mismatch" else {"pdo": "pdo", "pp": "ppg", "pk": "o_ppg"}[kind]
        rows = sorted(({k: {"res": v} for k, v in res.items()} if kind == "mismatch" else per).items(), key=lambda kv: -kv[1][key_] if hi else kv[1][key_])[:5]
        fmt = {"pdo": lambda v: n1(v), "res": lambda v: sg(100 * v), "ppg": lambda v: n1(v, 2), "o_ppg": lambda v: n1(v, 2)}[key_]
        bl.append(table(["", "Team", {"pdo": "PDO", "res": "Points % vs their shots", "ppg": "Power-play goals a game", "o_ppg": "Allowed a game"}[key_]], [[str(i + 1), D["teams"][k]["s"], fmt(v[key_])] for i, (k, v) in enumerate(rows)]))
    bl.append({"p": f"That's {n1(z)} standard deviations from the middle of the league. With {N} teams, the most extreme one is usually a little over 2 away just by chance."})
    bl.append({"h": "Will it last?"})
    bl.append({"p": {"pdo": "Almost certainly not at this level. The shot share is the better guide to where this team is headed.",
                     "goalie": f"Partly. Team save percentage has a first-half to second-half correlation of {f2(LR('nhl', 'svp') or 0)} over {LN('nhl') or 12} seasons, so there's some skill in it and a lot of noise. Expect him to land between here and average.",
                     "mismatch": "Probably not all of it. Expect the results to move toward the shots, without getting all the way there.",
                     "pp": "Less than you'd think. Expect them to stay on this side of average, but a good deal closer to it.",
                     "pk": "Less than you'd think. Expect them to stay on this side of average, but a good deal closer to it."}[kind]})
    gb_ = {"pdo": (("nobody takes the points back", "the next few months probably won't look like the last few") if hi else ("better luck is coming", "points lost now don't come back")),
           "goalie": (("he can win them any game", "a team leaning this hard on its goalie is one cold stretch from trouble") if hi else ("the skaters in front of him may be better than the goals against suggest", "until he turns it around, every mistake in front of him ends up in the net")),
           "mismatch": (("the points are already in the bank", "the results are running ahead of the shots") if hi else ("the shots are good, so the results should follow", "points lost now don't come back")),
           "pp": (("it's a weapon every night, especially against undisciplined teams", "teams that lean on the power play can struggle at even strength in the playoffs, where fewer penalties are called") if hi else ("goals should be easier to find than this, even without changing a thing", "it's costing them goals every week")),
           "pk": (("it takes away one of the opponent's best weapons", "some of it may be goaltending luck") if not hi else ("part of it should fix itself", "every penalty costs them more than it costs anyone else"))}[kind]
    bl.append({"h": "The good and the bad"})
    bl.append({"p": f"**The good:** {gb_[0]}."}); bl.append({"p": f"**The bad:** {gb_[1]}."})
    nl = nxt(D, t)
    if nl: bl.append({"p": nl})
    bl.append(learn())
    gname = c[7].name if kind == "goalie" else ""
    title = {"pdo": f"{tm['Short']} have been the {'luckiest' if hi else 'unluckiest'} team in hockey. What happens next?",
             "goalie": (f"{gname} is carrying {tm['short']}, and here's how much" if hi else f"{gname} is having a rough year. Here's what it has cost {tm['short']}"),
             "mismatch": f"{poss_(tm['Short'])} record and their shots don't match. Here's which one to believe",
             "pp": f"{poss_(tm['Short'])} power play is {'a weapon' if hi else 'a problem'}. Here's what it's worth",
             "pk": f"{poss_(tm['Short'])} penalty kill is {'leaking goals' if hi else 'a wall'}. Here's what it's worth"}[kind]
    dek = {"pdo": f"A {n1(x)} PDO. What it's worth in goals and wins, who's running hot or cold, and what happens next.",
           "goalie": f"{sg(x)} goals saved above average. Start by start, what he's meant for the team, and whether it lasts.",
           "mismatch": f"{pc(f['share'])} of the shots, a {m['rec']} record. What happened to teams like this before.",
           "pp": f"{n1(x, 2)} power-play goals a game. Who scores them, what it's worth, and whether it lasts.",
           "pk": f"{n1(x, 2)} power-play goals allowed a game. Where it comes from and what it costs."}[kind]
    return story(sid, "nhl", "deep", title, dek, bl, team=t, sub="hidden", fact=f"{kind}-{t}")



# ------------------------------------------------------------------------------------------------ 4. a unit: the attack or the defense
def unit_story(D, T, S, Gd, per, L, t, names, story, NOW, side, best):
    tm = T_(D, t); m = D["teams"][t]; f = per[t]; N = len(per); off = side == "offense"
    G = T[T.team == t].sort_values("date")
    key = "gf" if off else "ga"; r = rank(per, t, key, off)[0]
    sid = f"deep-nhl-unit-{side}-{t}-{NOW.strftime('%Y%m%d')}"
    word = "attack" if off else "defense"
    comp = components(f, L)
    a, b = ("Shot volume (for)", "Finishing (shooting %)") if off else ("Shot volume (against)", "Goaltending (save %)")
    bl = [{"p": f"{tm['Full']} {'score' if off else 'allow'} {n1(f[key], 2)} goals a game, {ordn(r)} of {N} (league average {n1(L[key], 2)})."},
          {"p": pick(sid + "h", (f"Two things decide that number: how many shots they {'take' if off else 'allow'}, and how many go in. The first one carries over from month to month. The second mostly doesn't, so it matters which one is doing the work."),
                     f"Is it the number of shots, or how many go in? For {tm['short']}, the answer says a lot about the rest of the season.")},
          {"stats": [["Goals " + ("for" if off else "against"), n1(f[key], 2), f"{ordn(r)} of {N}"], ["Shots " + ("for" if off else "against"), n1(f["sf" if off else "sa"]), "a game"],
                     ["Shooting %" if off else "Save %", pc(f["sh"]) if off else n1(f["svp"], 3), "league " + (pc(L["sh"]) if off else n1(L["svp"], 3))],
                     ["Power play" if off else "Penalty kill", n1(f["ppg" if off else "o_ppg"], 2), "goals a game " + ("scored" if off else "allowed")]]}]
    bl.append({"h": "Volume or percentages?"})
    bl.append({"chart": {"type": "cbar", "title": f"{tm['place']}: the {word} in goals a game vs an average team", "d": 2, "rows": [{"k": k, "v": round(float(comp[k]), 2)} for k in (a, b)],
                         "note": "Shot volume is the repeatable part; the percentage is the part that swings."}})
    va, vb = comp[a], comp[b]
    bl.append({"p": f"**{a}** ({sg(va, 2)} goals a game): {comp_text(a, f, L, per, t)}. **{b}** ({sg(vb, 2)}): {comp_text(b, f, L, per, t)}. "
                    + (("It's built on both. The volume should last, and the percentages may cool a little." if min(va, vb) > .25 and abs(va - vb) < .15 else
                        "It's built on volume, which is the part that lasts." if va > vb else "It's built on the percentages, which are harder to keep.") if best else
                       ("The volume is the problem, and that doesn't fix itself." if va < vb else "The percentages are the problem, and those usually improve on their own."))})
    bl.append({"h": "Special teams"})
    if off:
        bl.append({"p": f"The power play scores {n1(f['ppg'], 2)} goals a game ({ordn(rank(per, t, 'ppg')[0])} of {N}), {pc(G.ppg.sum() / max(G.g.sum(), 1), 0)} of their goals. "
                        + ("A power play this good can carry an attack through dry spells at even strength." if rank(per, t, 'ppg')[0] <= 8 else "The man advantage isn't doing much of the work." )})
    else:
        bl.append({"p": f"The penalty kill allows {n1(f['o_ppg'], 2)} goals a game ({ordn(rank(per, t, 'o_ppg', False)[0])} of {N}), and they take {n1(f['pim'])} penalty minutes a game ({ordn(rank(per, t, 'pim', False)[0])}). "
                        + ("Staying out of the box is half the battle." if rank(per, t, 'pim', False)[0] <= 10 else "Fewer penalties would take pressure off the kill." if rank(per, t, 'pim', False)[0] > 20 else "")})
    bl.append({"h": "The players"})
    sk = skaters(S, t, names=names); reg = sk[(sk.gp >= 6)]
    if off and len(reg):
        top = reg.sort_values("pts", ascending=False).head(6)
        bl.append(table(["Skater", "GP", "G", "A", "Pts", "Shots", "SH%"], [[q.name, int(q.gp), int(q.g), int(q.a), int(q.pts), int(q.sog), pc(q.shp) if q.sog else "-"] for q in top.itertuples()]))
        hot, cold = shooters(S, t, L, names)
        txt = f"{top.iloc[0]['name']} leads with {int(top.iloc[0].pts)} points. "
        if hot and hot[0].d > 2: txt += f"{hot[0].name} is shooting {pc(hot[0].shp)}, well above the league's {pc(L['sh'])}: about {round(hot[0].d)} goals more than an average shooter would have. "
        if cold and cold[0].d < -2: txt += f"{cold[0].name} is at {pc(cold[0].shp)}, about {round(-cold[0].d)} goals fewer than an average shooter would have on the same shots."
        bl.append({"p": txt.strip()})
        # depth: how top-heavy the scoring is, against the league
        def top3(tt):
            q = skaters(S, tt); return q.sort_values("g", ascending=False).head(3).g.sum() / max(q.g.sum(), 1) if len(q) else float("nan")
        sh3 = top3(t); lg3 = float(np.nanmean([top3(tt) for tt in per]))
        five = int((reg.g >= 5).sum())
        bl.append({"h": "Depth"})
        bl.append({"p": f"Their top three goal scorers have {pc(sh3, 0)} of the team's goals (league average {pc(lg3, 0)}), and {plural(five, 'skater')} {'has' if five == 1 else 'have'} five or more. "
                        + (("The scoring is top-heavy." if sh3 > lg3 + .05 else "The scoring comes from everywhere." if sh3 < lg3 - .05 else "The scoring is spread about like an average team's.") if best else
                           ("The depth isn't scoring." if sh3 > lg3 + .05 else "There's no go-to scorer." if sh3 < lg3 - .05 else "It's not one line's fault; the whole lineup is quiet."))})
        ppl = reg.sort_values("ppg", ascending=False).head(3)
        if len(ppl) and ppl.ppg.sum() > 0: bl.append({"p": "Power-play goals: " + "; ".join(f"{q.name} ({int(q.ppg)})" for q in ppl.itertuples()) + f", out of {int(G.ppg.sum())} for the team."})
    else:
        gg = goalies(Gd, t, L["gsvp"], names)
        if len(gg):
            bl.append(table(["Goalie", "Starts", "Save %", "Saved above avg"], [[q.name, int(q.gs), n1(q.svp, 3), sg(q.gsaa)] for q in gg.head(3).itertuples()]))
        dmen = sk[(sk.pos == "D") & (sk.gp >= 6)].sort_values("toi", ascending=False).head(4)
        if len(dmen):
            bl.append({"p": "The defensemen carrying the minutes: " + "; ".join(f"{q.name} ({n1(q.toi)} minutes a night, {int(q.blk)} blocked shots, {sg(q.pm, 0)})" for q in dmen.itertuples()) + "."})
        if len(gg):
            g0 = gg.iloc[0]
            bl.append({"p": f"In net, {g0['name']} is {sg(g0.gsaa)} goals against an average goalie on the same shots. " + ("That's a big part of this defense." if g0.gsaa > 5 else "That's dragging the numbers down." if g0.gsaa < -5 else "That's about average: the skaters are the story.")})
    bl.append({"h": "Game by game"})
    lastg = G.tail(16)
    bl.append({"chart": {"type": "bars", "title": f"{tm['place']}: goals {'scored' if off else 'allowed'} in each of the last {len(lastg)} games", "y": "goals",
                         "bars": [{"x": pd.Timestamp(q.date).strftime("%b %-d"), "v": int(q.g if off else q.ga), "tip": f"vs {D['teams'].get(q.opp, {}).get('s', '')}: {int(q.g)}-{int(q.ga)}, shots {int(q.sog)}-{int(q.o_sog)}"} for q in lastg.itertuples()]}})
    th = (G.g if off else G.ga)
    bl.append({"p": f"They've {'scored' if off else 'allowed'} {'four or more' if off else 'one or fewer'} in {int((th >= 4).sum() if off else (th <= 1).sum())} of {len(G)} games, and "
                    f"{'two or fewer' if off else 'four or more'} in {int((th <= 2).sum() if off else (th >= 4).sum())}."})
    gd_ = G[G.opp.map(lambda o: opp_power(D, o) > 0)]; fg_ = factors(gd_) if len(gd_) >= 4 else None; fh, fr = factors(G[G.home]), factors(G[~G.home])
    txt = ""
    if fg_: txt += f"Against above-average teams it's {n1(fg_[key], 2)} goals a game {'for' if off else 'against'} ({plural(len(gd_), 'game')}). "
    if fh and fr: txt += f"At home {n1(fh[key], 2)}, on the road {n1(fr[key], 2)}."
    if txt: bl.append({"p": txt})
    bl.append({"h": "What lasts"})
    bl.append({"p": (f"We split each of {LN('nhl') or 12} past seasons in half and asked how well the first half predicted the second (1 is perfectly, 0 is not at all). Shots {'for' if off else 'against'} came out at {f2(LR('nhl', 'sf' if off else 'sa') or 0)}, "
                     f"{'shooting' if off else 'save'} percentage at {f2(LR('nhl', 'sh' if off else 'svp') or 0)}. So count on {tm['short']} to keep {'taking' if off else 'allowing'} about {n1(f['sf' if off else 'sa'])} shots a game, "
                     f"and expect their {'shooting' if off else 'save'} percentage ({pc(f['sh']) if off else n1(f['svp'], 3)}) to move toward the league's {pc(L['sh']) if off else n1(L['svp'], 3)}." + (" A goalie having a year like this usually keeps some of it." if not off and len(goalies(Gd, t, L['gsvp'], names)) and goalies(Gd, t, L['gsvp'], names).iloc[0].gsaa > 8 else ""))})
    bl.append({"h": "How it compares"})
    top5 = sorted(per.items(), key=lambda kv: -kv[1][key] if (off == best) else kv[1][key])[:5]
    bl.append(table(["Rank", "Team", "Goals a game"], [[str(i + 1 if best else N - i), D["teams"][k]["s"], n1(v[key], 2)] for i, (k, v) in enumerate(top5)]))
    l10 = factors(G.tail(10))
    bl.append({"p": f"Over the last ten games: {n1(l10[key], 2)} goals {'for' if off else 'against'} a game, against {n1(f[key], 2)} for the season." })
    bl.append({"h": "What it means"})
    bl.append({"p": f"At about six goals a win, a {word} {n1(abs(f[key] - L[key]), 2)} goals a game {'better' if (f[key] > L[key]) == off else 'worse'} than average {'is worth' if best else 'costs'} roughly {round(abs(f[key] - L[key]) * 82 / 6)} wins over a full season. "
                    f"{tm['Short']} are {m['rec']} and {ordn(m['rk'])} in BFS Power."})
    nl = nxt(D, t)
    if nl: bl.append({"p": nl})
    bl.append(learn())
    title = (f"How {tm['short']} built {'the best' if r == 1 else 'one of the best'} {word}{'s' if r != 1 else ''} in hockey" if best else f"What's broken in {poss_(tm['short'])} {word}")
    dek = f"{n1(f[key], 2)} goals a game {'for' if off else 'against'}, {ordn(r)} of {N}. Volume vs percentages, special teams, the players and what it's worth."
    return story(sid, "nhl", "deep", title, dek, bl, team=t, sub="unit", fact=f"{side}-{t}")


def nhl_deep(D, story, NOW, sdv, old, FAN=None):
    X = load(D["season"], sdv)
    if X is None: return []
    T, S, Gd = X
    L, per = league(T, set(D["teams"]), Gd)
    if not per: return []
    names = full_names(S, FAN); names.update(full_names(Gd.assign(pos="G"), FAN))
    def age(s): return (NOW - datetime.datetime.fromisoformat(s.get("first", s["at"]))).total_seconds() / 86400
    TD = NOW.strftime('%Y%m%d'); now_ = lambda s: str(s["id"]).endswith(TD)      # today's piece (rewritten in place); anything older is a past one
    recent = [s for s in old if s.get("sport") == "nhl" and s.get("kind") == "deep"]
    today = {s.get("sub"): s for s in recent if now_(s)}
    out = []; taken = set()
    tw = today.get("without")
    cands = []
    cov = {s.get("team") for s in recent if s.get("sub") == "without" and not now_(s) and age(s) < 21}
    for t in per:
        if tw and t != tw.get("team"): continue
        if not tw and t in cov: continue
        for a in absences(T, S, Gd, t):
            try:
                s = without_story(D, T, S, Gd, per, L, t, a, names, story, NOW, FAN)
                if s and (not tw or s["id"] == tw["id"]): cands.append(s)
            except Exception:
                import traceback; traceback.print_exc()
    if cands:
        b = max(cands, key=lambda s: s["score"])
        if b["score"] >= 1 or tw: out.append(b); taken.add(b["team"])
    td = today.get("diagnosis")
    mode = ("good" if any(w in td["title"] for w in ("got this good", "what's real")) else "bad") if td else ("bad" if NOW.date().toordinal() % 2 == 0 else "good")
    cov = {s.get("team") for s in recent if not now_(s) and age(s) < 14} | {s.get("team") for s in recent if s.get("sub") == "diagnosis" and not now_(s) and age(s) < 35} | taken
    cand = []
    for t in per:
        if td and t != td.get("team"): continue
        if not td and t in cov: continue
        m_ = D["teams"][t]; ptp = (2 * m_["w"] + m_.get("otl", 0)) / max(2 * m_["gp"], 1)
        if not td and mode == "bad" and not (m_["P"] < 0 and ptp < .5): continue
        if not td and mode == "good" and not (m_["P"] > 0 and ptp > .58): continue
        cand.append(((-m_["P"] if mode == "bad" else m_["P"]), t))
    if cand:
        try:
            s = diagnosis_story(D, T, S, Gd, per, L, max(cand)[1], names, story, NOW, mode)
            if s: out.append(s); taken.add(s["team"])
        except Exception:
            import traceback; traceback.print_exc()
    th = today.get("hidden")
    used = {s.get("fact") for s in recent if s.get("sub") == "hidden" and not now_(s) and age(s) < 30} | {str(s.get("fact", "")).split("-")[0] + "-k" for s in recent if s.get("sub") == "hidden" and not now_(s) and age(s) < 6}
    try:
        s = hidden_story(D, T, S, Gd, per, L, names, story, NOW, used if not th else set(), skip=() if th else taken)
        if s and (not th or s.get("fact") == th.get("fact")): out.append(s)
    except Exception:
        import traceback; traceback.print_exc()
    tu = today.get("unit"); side = "offense" if NOW.date().toordinal() % 2 == 0 else "defense"; best = (NOW.date().toordinal() // 2) % 2 == 0
    if tu: side = str(tu.get("fact", "offense-")).split("-")[0]; best = "broken" not in tu["title"]
    usedu = {s.get("fact") for s in recent if s.get("sub") == "unit" and not now_(s) and age(s) < 30}
    key = "gf" if side == "offense" else "ga"; hi = (side == "offense") == best
    up_ = [t for t in per if (tu and t == tu.get("team")) or (not tu and t not in taken and f"{side}-{t}" not in usedu)]
    if up_:
        try:
            s = unit_story(D, T, S, Gd, per, L, max(up_, key=lambda t: per[t][key] if hi else -per[t][key]), names, story, NOW, side, best)
            if s: out.append(s)
        except Exception:
            import traceback; traceback.print_exc()
    words = lambda s: sum(len(b["p"].split()) for b in s["blocks"] if "p" in b)
    return [s for s in out if words(s) >= 300]
