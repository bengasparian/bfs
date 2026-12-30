"""How a game was won: the best games of the last two days, taken apart play by play (NBA, WNBA, college basketball, NHL, NFL).

The score flow, the moment the lead changed for good, the run that decided it, the numbers that were furthest from normal, and who did it. Everything comes from the open
play-by-play files (sportsdataverse, nflverse), which arrive the morning after; a story runs once and is not rewritten. A game BFS already has an upset story on is left out."""
import datetime, json, re
import numpy as np, pandas as pd
from . import sources as S
from .stories_deep import pick, ordn, n1, sg, pc, plural, next_line, words, surname

ET = "America/New_York"
PBP = {"nba": "espn_nba_pbp", "wnba": "espn_wnba_pbp", "ncaam": "espn_mens_college_basketball_pbp"}
MAX = {"nba": 2, "wnba": 1, "ncaam": 2, "nhl": 2, "nfl": 3}       # stories a league can get in one day
cap = lambda s: s[:1].upper() + s[1:]
poss = lambda n: n + ("'" if n.endswith("s") else "'s")


def nm(D, t): m = D["teams"].get(t) or {}; return m.get("s") or m.get("n") or "?"
def the(sp, D, t): return nm(D, t) if sp == "ncaam" else "the " + nm(D, t)
def be(sp): return "is" if sp == "ncaam" else "are"
def col(D, t): return "#" + ((D["teams"].get(t) or {}).get("c") or "888888")


def games(D, sp, NOW, old, days=2.2):
    """finished games of the last days that don't have a story yet, the most interesting first"""
    have = {str(s["id"]) for s in old}; gone = {str(s.get("gid")) for s in old if s.get("sub") == "game"}; t0 = (NOW - datetime.datetime(2000, 1, 1, tzinfo=datetime.timezone.utc)).total_seconds() / 86400; T = D["teams"]; n = len(D["order"]); out = []
    for g in D["games"]:
        gid, t, h, a, hs, as_, p = g[:7]
        if t0 - t > days or hs is None or hs == as_ or h not in T or a not in T or str(gid) in gone or f"{sp}-upset-{gid}" in have: continue
        close = 1 / (1 + abs(hs - as_) / {"nhl": 1.2, "nfl": 5}.get(sp, 6)); rank = 1 - (T[h]["rk"] + T[a]["rk"]) / 2 / n; w = p if hs > as_ else 1 - (p if p is not None else .5); w = .5 if w is None else w
        if abs(hs - as_) > {"nhl": 3, "nfl": 17, "ncaam": 15}.get(sp, 18) or (sp == "ncaam" and max(T[h]["rk"], T[a]["rk"]) > 110): continue      # a rout has no story in it
        out.append((1.2 * close + rank * (3 if sp == "ncaam" else 1.2) + .8 * (1 - w), g))
    return [g for _, g in sorted(out, key=lambda x: -x[0])]


def before(D, sp, g):
    """what BFS thought before it, and what it means now"""
    gid, t, h, a, hs, as_, p = g[:7]; w, l = (h, a) if hs > as_ else (a, h); pw = None if p is None else p if hs > as_ else 1 - p; T = D["teams"]
    x = "" if pw is None else f"BFS had {the(sp, D, w)} at **{'over 99%' if pw > .99 else pc(pw, 0)}** before the game" + (", so this went the way the numbers leaned. " if pw >= .6 else ", close to a coin flip. " if pw >= .42 else ", so this one counts as a surprise. ")
    y = f"{cap(the(sp, D, w))} {be(sp)} {T[w]['rec']} and {ordn(T[w]['rk'])} in BFS Power, {the(sp, D, l)} {T[l]['rec']} and {ordn(T[l]['rk'])}."
    nx = next_line(D, w, sp); return {"p": x + y + (f" {nx.replace('Next up, with', f'Next for {the(sp, D, w)}, with')}" if nx else "")}


# ---------------------------------------------------------------- basketball
def flow(d, home):
    """the score after every scoring play from one side: [(seconds played, margin, text, period, clock)]"""
    d = d.sort_values("game_play_number"); per = d.period_number.astype(int); L = 1200 if per.max() <= 2 and "half" in d and d.clock_minutes.max() >= 13 else None; out = []; q = 720; lm = 0
    if d.clock_minutes.max() >= 13: q = 1200
    reg = 4 if q == 720 else 2
    if q == 720 and d.clock_minutes.max() <= 10 and (d.clock_minutes == 10).any(): q = 600      # the WNBA and its ten-minute quarters
    for r in d.itertuples():
        k = int(r.period_number); left = float(r.clock_minutes or 0) * 60 + float(r.clock_seconds or 0); s = (k - 1) * q + q - left if k <= reg else reg * q + (k - reg - 1) * 300 + 300 - left
        m = (r.home_score - r.away_score) * (1 if home else -1)
        if m != lm: out.append((max(0, s), int(m), str(r.text or ""), k, str(r.clock_display_value))); lm = m
    return out, q, reg


def when(k, clock, reg):
    clock = re.sub(r"^0:0?(\d+(?:\.\d)?)$", lambda m: f"{m.group(1)} second" + ("" if m.group(1) in ("1", "1.0") else "s"), clock); return f"{clock} left in the {['first', 'second', 'third', 'fourth'][k - 1]} {'quarter' if reg == 4 else 'half'}" if k <= reg else f"{clock} left in overtime" if k == reg + 1 else f"{clock} left in the {ordn(k - reg)} overtime"


def hoops(sp, D, g, story, NOW, PB, BX, PL, four):
    gid, t, h, a, hs, as_, p = g[:7]; w, l = (h, a) if hs > as_ else (a, h); d = PB[PB.game_id.astype("int64").astype(str) == str(gid)]
    if len(d) < 150: return None
    F, q, reg = flow(d, w == h); end = int(abs(hs - as_))
    if not F or F[-1][1] != end: return None      # the file is cut short, or doesn't agree with the final
    W, L_ = the(sp, D, w), the(sp, D, l); M = [0] + [f[1] for f in F]; last = max((i for i, f in enumerate(F) if (F[i - 1][1] if i else 0) <= 0 < f[1]), default=0); f = F[last]; low, high = min(M), max(M); total = max(F[-1][0], reg * q)
    ch = 0; side = 0
    for m in M:
        s = (m > 0) - (m < 0)
        if s and side and s != side: ch += 1
        if s: side = s
    ties = sum(1 for x in M[1:] if x == 0); lead = 0.; pt, pm = 0., 0
    for s, m, *_ in F + [(total, F[-1][1])]:
        if pm > 0: lead += s - pt
        pt, pm = s, m
    # the longest run without an answer by either side: points in a row
    run = {1: (0, 0, 0), -1: (0, 0, 0)}; cur = [0, 0, 0]
    for i, x in enumerate(F):
        dm = x[1] - (F[i - 1][1] if i else 0); s = 1 if dm > 0 else -1
        if s != cur[0]: cur = [s, 0, i]
        cur[1] += abs(dm)
        if cur[1] > run[s][0]: run[s] = (cur[1], cur[2], i)
    late = total - f[0]; comeback = -low
    qs = []
    for k in range(1, max(x[3] for x in F) + 1):
        e = [x for x in F if x[3] <= k]; b = [x for x in F if x[3] < k]; qs.append((e[-1][1] if e else 0) - (b[-1][1] if b else 0))
    name = [("1st", "2nd", "3rd", "4th")[k] if reg == 4 else ("1st half", "2nd half")[k] for k in range(reg)] + ["OT" if k == 0 else f"{k + 1}OT" for k in range(len(qs) - reg)]
    B = []; step = 60 if q != 1200 else 100; i = 0; m = 0
    for s in range(step, int(total) + 1, step):
        while i < len(F) and F[i][0] <= s: m = F[i][1]; i += 1
        k = min(int((s - 1) // q), reg - 1) if s <= reg * q else reg + int((s - 1 - reg * q) // 300); B.append({"x": name[k] if k < len(name) else "OT", "v": m, "tip": f"{plural(s // 60, 'minute')} in: " + ("level" if m == 0 else f"{nm(D, w) if m > 0 else nm(D, l)} by {abs(m)}")})
    if B: B[-1]["v"] = end
    done = lambda x: re.sub(r"\s+", " ", x).strip().rstrip(".")
    lede = f"**{cap(W)}** beat **{L_}** {int(max(hs, as_))}-{int(min(hs, as_))}" + (" in overtime" if len(qs) == reg + 1 else f" in {['two', 'three', 'four', 'five'][len(qs) - reg - 2]} overtimes" if len(qs) > reg + 1 else "") + ". "
    lede += (f"They were down {comeback} at one point." if comeback >= 10 else f"The lead changed hands {ch} times." if ch >= 8 else f"Nobody led by more than {max(high, -low)}." if max(high, -low) <= 9 else f"They led for {pc(lead / total, 0)} of the night." if lead / total > .75 else f"The lead changed hands {plural(ch, 'time')}, and the last change stuck.")
    if sp == "ncaam": lede = lede.replace("They were", "It was").replace("They led", "It led")
    bl = [{"p": lede}, {"chart": {"type": "bars", "flow": 1, "title": f"The lead, minute by minute: {nm(D, w)} against {nm(D, l)}", "y": f"{poss(nm(D, w))} lead (points)", "bars": B, "note": f"Above the line {nm(D, w)} led, below it {nm(D, l)} did."}},
          {"h": "Where it was decided"}]
    x = f"{cap(W)} went ahead for good with {when(f[3], f[4], reg)}" + (f" ({done(f[2])})" if 8 < len(done(f[2])) < 110 else "") + ". " if f[0] > 120 else f"{cap(W)} went ahead in the opening minutes and never gave it back. "
    x += (f"The whole game was still open {'a minute' if late < 75 else f'{int(late // 60)} minutes'} from the end. " if late <= 300 else "") + (f"Before that {L_} had led by as many as {comeback}. " if comeback >= 6 and f[0] > 120 else "")
    r = run[1]; r2 = run[-1]
    if r[0] >= 7: s0, s1 = F[r[1]], F[r[2]]; x += f"The biggest push was {r[0]} straight points, {'all in the ' + ['first', 'second', 'third', 'fourth'][s0[3] - 1] + (' quarter' if reg == 4 else ' half') if s0[3] == s1[3] <= reg else 'across the break' if s1[3] <= reg else 'on the way through overtime'}, which moved the margin from {'level' if (F[r[1] - 1][1] if r[1] else 0) == 0 else sg(F[r[1] - 1][1], 0)} to {'level' if s1[1] == 0 else sg(s1[1], 0)}. "
    if r2[0] >= 8: x += f"{cap(L_)} had a run of {r2[0]} straight of their own." if sp != "ncaam" else f"{cap(L_)} had a run of {r2[0]} straight of its own."
    bl.append({"p": x.strip()}); best = int(np.argmax(qs))
    bl.append({"table": {"cols": ["By period"] + name[:len(qs)], "rows": [[f"{poss(nm(D, w))} margin"] + [sg(v, 0) if v else "even" for v in qs]]}})
    if qs[best] >= 5 and end - qs[best] < 0: bl.append({"p": f"{'Its' if sp == 'ncaam' else 'Their'} best stretch was the {['first', 'second', 'third', 'fourth'][best] + (' quarter' if reg == 4 else ' half') if best < reg else 'overtime'}, {sg(qs[best], 0)}. {'It' if sp == 'ncaam' else 'They'} lost the rest of the night by {qs[best] - end}{', which is why it was close' if end <= 8 else ''}."})
    elif qs[best] >= 5: bl.append({"p": f"Most of it came in the {['first', 'second', 'third', 'fourth'][best] + (' quarter' if reg == 4 else ' half') if best < reg else 'overtime'}: {sg(qs[best], 0)} there, {'even' if end - qs[best] == 0 else sg(end - qs[best], 0)} over the rest of the game."})
    from .stories import _how_it_happened
    H = _how_it_happened(sp, D, BX, g, w, l) if BX is not None else []
    if H: H[0] = {"h": "What was different"}; bl += H
    # the three-point line, and how the two teams finished
    if BX is not None:
        bx = {k: BX[(BX.gid == str(gid)) & (BX.team == str(k))] for k in (w, l)}
        if all(len(v) == 1 for v in bx.values()):
            m = {k: (int(v.tpm.iloc[0]), int(v.tpa.iloc[0])) for k, v in bx.items()}; se = {k: (lambda z: z.tpm.sum() / max(z.tpa.sum(), 1))(BX[BX.team == str(k)]) for k in (w, l)}; d3 = 3 * (m[w][0] - m[l][0]); hot = lambda k: m[k][0] - se[k] * m[k][1]
            x = f"From three, {W} went {m[w][0]}-for-{m[w][1]} and {L_} {m[l][0]}-for-{m[l][1]}. " + (f"That's {d3} points in favor of the winners on shots from deep alone. " if d3 >= 6 else f"The losers actually won that line by {-d3} points. " if d3 <= -6 else "So the three-point line didn't separate them. ")
            k = max((w, l), key=lambda z: abs(hot(z))); v = hot(k)
            if abs(v) >= 2.5: x += f"At {'its' if sp == 'ncaam' else 'their'} usual {pc(se[k], 0)}, {the(sp, D, k)} would have made about {n1(se[k] * m[k][1], 0)} of those, so {n1(3 * abs(v), 0)} points of this game were {'a hot' if v > 0 else 'a cold'} night from three."
            bl.append({"p": x.strip()})
    if total >= reg * q:
        five = [f for f in F if f[0] <= total - 300]; m5 = five[-1][1] if five else 0; ln = end - m5
        bl.append({"p": f"With five minutes to play {W if m5 > 0 else L_ if m5 < 0 else 'the two teams'} {'led by ' + str(abs(m5)) if m5 else 'were level'}. " + (f"From there {W} won the finish by {ln}." if ln > 0 else f"From there {L_} won the finish by {-ln}, and it wasn't enough." if ln < 0 else "The finish was even.") + (" That's the part people remember, and the part that says the least about who is better: over a season, records in close games mostly come out near even." if end <= 6 else "")})
    P = PL[PL.game_id.astype("int64").astype(str) == str(gid)].copy() if PL is not None else None
    if P is not None and len(P) > 12:
        for c in ("points", "rebounds", "assists", "steals", "blocks", "turnovers", "minutes", "plus_minus", "field_goals_made", "field_goals_attempted", "free_throws_made", "free_throws_attempted", "offensive_rebounds", "defensive_rebounds", "fouls"): P[c] = pd.to_numeric(P[c].astype(str).str.replace("+", ""), errors="coerce").fillna(0) if c in P else 0.
        P["gs"] = P.points + .4 * P.field_goals_made - .7 * P.field_goals_attempted - .4 * (P.free_throws_attempted - P.free_throws_made) + .7 * P.offensive_rebounds + .3 * P.defensive_rebounds + P.steals + .7 * P.assists + .7 * P.blocks - .4 * P.fouls - P.turnovers
        P["t"] = P.team_id.astype("int64").astype(str); X = pd.concat([P[P.t == w].nlargest(4, "gs"), P[P.t == l].nlargest(3, "gs")]); top = P[P.t == w].nlargest(1, "gs").iloc[0]; opp = P[P.t == l].nlargest(1, "gs").iloc[0]; one = lambda r: f"{int(r.points)} points, {plural(r.rebounds, 'rebound')} and {plural(r.assists, 'assist')} on {int(r.field_goals_made)}-of-{int(r.field_goals_attempted)} shooting"
        A = PL[(PL.athlete_id == top.athlete_id) & (PL.game_id != top.game_id)]; av = pd.to_numeric(A.points, errors="coerce").dropna()
        bl += [{"h": "Who did it"}, {"p": f"**{top.athlete_display_name}** had the best line of the night for {W}: {one(top)}" + (f". He came in averaging {n1(av.mean())} points" if len(av) >= 5 and sp != "wnba" else f". She came in averaging {n1(av.mean())} points" if len(av) >= 5 else "") + f". For {L_}, **{opp.athlete_display_name}** had {one(opp)}."},
               {"table": {"cols": ["Player", "Team", "MIN", "PTS", "REB", "AST", "FG", "+/-"][:8 if P.plus_minus.abs().sum() else 7], "rows": [[*x] if P.plus_minus.abs().sum() else [*x][:7] for x in [[r.athlete_display_name, r.team_abbreviation, str(int(r.minutes)), str(int(r.points)), str(int(r.rebounds)), str(int(r.assists)), f"{int(r.field_goals_made)}-{int(r.field_goals_attempted)}", f"{int(r.plus_minus):+d}" if r.plus_minus else "0"] for r in X.itertuples()]]}},
               {"p": "Plus-minus is the score while a player was on the floor. In one game it says more about who he played with than about him, so read it as part of the story of the night, not as a grade."}]
        if not P.plus_minus.abs().sum(): bl.pop()      # college box scores don't carry it
    bl += [{"h": "What it means"}, before(D, sp, g), {"p": f"One game moves a rating only a little, and it should: a single night is mostly {'shooting' if sp != 'nhl' else 'bounces'}. " + (f"A margin of {end} between these two says they're close, not that one is clearly better." if end <= 5 else f"What carries over is how the {end} points were made. Rebounding and turnovers tend to come back the next week; a hot shooting night usually doesn't.")}]
    ti = pick(f"{gid}t", *([f"How {W} came back from {comeback} down to beat {L_}", f"Down {comeback}, {W} beat {L_} anyway. Here's how"] if comeback >= 12 else [f"{ch} lead changes, one winner: how {W} beat {L_}", f"How {W} got past {L_} in a game nobody could hold"] if ch >= 10 else [f"How {W} beat {L_}, minute by minute", f"Where the {nm(D, w)}-{nm(D, l)} game was won", f"What decided the {nm(D, w)}-{nm(D, l)} game"]))
    if sp == "ncaam": ti = ti.replace(f"{W} beat {L_} anyway", f"{W} beats {L_} anyway")
    return story(f"deep-{sp}-game-{gid}", sp, "deep", cap(ti), f"{int(max(hs, as_))}-{int(min(hs, as_))}: the lead minute by minute, the run that decided it and what was different from normal.", bl, team=w, teams=[w, l], sub="game", fact=f"game-{gid}", gid=str(gid))


# ---------------------------------------------------------------- hockey
def hockey(D, g, story, NOW, K, SK, GO):
    gid, t, h, a, hs, as_, p = g[:7]; w, l = (h, a) if hs > as_ else (a, h); i = int(str(gid)[3:]); d = K[K.game_id == i]
    if len(d) < 100: return None
    W, L_ = "the " + nm(D, w), "the " + nm(D, l); sidew = "home" if w == h else "away"; G = d[(d.event_type == "GOAL") & (d.period_type.astype(str) != "SHOOTOUT")].sort_values("game_seconds"); so = d.period_type.astype(str).eq("SHOOTOUT").any()
    hg, ag = int((G.event_team_type == "home").sum()), int((G.event_team_type == "away").sum()); reg = lambda s: 60 * s
    if (hg, ag) != (int(hs) - (so and hs > as_), int(as_) - (so and as_ > hs)): return None
    sh = d[d.xg.notna() & d.event_type.isin(["GOAL", "SHOT", "SHOT_ON_GOAL", "MISSED_SHOT"]) & (d.period_type.astype(str) != "SHOOTOUT")]; X = {k: float(sh.xg[sh.event_team_type == k].sum()) for k in ("home", "away")}; ne = G[~G.empty_net.fillna(False).astype(bool)]
    lo = "away" if sidew == "home" else "home"; xw, xl = X[sidew], X[lo]
    if xw + xl < 2: return None
    on = lambda k: int((sh[(sh.event_team_type == k)].event_type.isin(["GOAL", "SHOT", "SHOT_ON_GOAL"])).sum()); sw, sl = on(sidew), on(lo)
    per = lambda r: {1: "1st", 2: "2nd", 3: "3rd"}.get(int(r.period), "OT"); sc = [0, 0]; rows = []; lead = []
    for r in G.itertuples():
        mine = r.event_team_type == sidew; sc[0 if mine else 1] += 1; lead.append((r, sc[0] - sc[1])); st = str(r.strength_state or ""); my, his = (int(st.split("v")[0]), int(st.split("v")[1])) if re.match(r"^\d+v\d+$", st) else (5, 5)
        rows.append([f"{per(r)} {r.period_time}", nm(D, w) if mine else nm(D, l), str(r.event_player_1_name), "empty net" if r.empty_net is True else "power play" if my > his else "short-handed" if my < his else "even strength", f"{r.xg * 100:.0f}%" if r.xg == r.xg else "–", f"{sc[0]}-{sc[1]}"])
    win = next((r for k, (r, m) in enumerate(lead) if m > 0 and all(x[1] > 0 for x in lead[k:])), None); low = min([m for _, m in lead] + [0])
    v = GO[GO.game_id == i].copy() if GO is not None else None; gw = gl = None
    if v is not None and len(v):
        v["m"] = v.toi.astype(str).str.split(":").str[0].astype(float); V = {k: v[v.home_away == k].nlargest(1, "m") for k in ("home", "away")}
        gs = {k: float(sh.xg[(sh.event_team_type == ("away" if k == "home" else "home")) & ~sh.empty_net.fillna(False).astype(bool)].sum()) - int((ne.event_team_type == ("away" if k == "home" else "home")).sum()) for k in V}; gw, gl = (V[sidew].iloc[0], gs[sidew]) if len(V[sidew]) else None, (V[lo].iloc[0], gs[lo]) if len(V[lo]) else None
    better = xw > xl
    lede = f"**{cap(W)}** beat **{L_}** {int(max(hs, as_))}-{int(min(hs, as_))}" + (" in a shootout" if so else " in overtime" if d.period.max() > 3 else "") + ". " + (f"They were {'two' if low == -2 else 'three' if low == -3 else 'four'} goals down on the way." if low <= -2 else f"They had the better chances, {n1(xw)} expected goals to {n1(xl)}, and it held up." if xw - xl > .6 else f"By the chances it should have gone the other way: {n1(xl)} expected goals for {L_}, {n1(xw)} for {W}." if xl - xw > .6 else f"The chances were close to even: {n1(xw)} expected goals to {n1(xl)}.")
    # the chances, period by period
    B = []; tt = 0.; E_ = sh.assign(s=np.where(sh.event_team_type == sidew, sh.xg, -sh.xg)).sort_values("game_seconds"); end = int(np.ceil(max(d.game_seconds.max(), 3600) / 180) * 180)
    for s in range(180, end + 1, 180): tt = float(E_.s[E_.game_seconds <= s].sum()); B.append({"x": {0: "1st", 1: "2nd", 2: "3rd"}.get((s - 1) // 1200, "OT"), "v": round(tt, 2), "tip": f"{s // 60} minutes in: " + ("even" if abs(tt) < .05 else f"{nm(D, w) if tt >= 0 else nm(D, l)} ahead by {abs(tt):.1f} expected goals")})
    bl = [{"p": lede}, {"table": {"cols": ["Goal", "Team", "Scorer", "How", "Chance", f"Score ({nm(D, w)} first)"], "rows": rows}}, {"p": "**Chance** is how often a shot like that goes in: where it was taken from, the angle, what came just before it. A 5% goal is a great shot or a goalie's mistake; a 30% goal is a play that beat the whole defense before the shot." + (" The shootout came after all of these." if so else "")},
          {"h": "Who had the better of it"}, {"chart": {"type": "bars", "flow": 1, "title": f"The chances, three minutes at a time: {nm(D, w)} against {nm(D, l)}", "y": f"{poss(nm(D, w))} lead in expected goals", "bars": B, "note": f"Above the line {nm(D, w)} had created more by then, below it {nm(D, l)}."}},
          {"p": f"Shots on goal were {sw}-{sl} {'for' if sw > sl else 'against' if sw < sl else 'even between'} {W if sw != sl else 'them'}, and expected goals {n1(xw)}-{n1(xl)}. " + (f"{cap(W)} earned this one. A team that wins the chances by that much wins more often than not." if xw - xl > .6 else f"That happens. The team with fewer chances still wins plenty of hockey games, because {n1(xl)} expected goals can turn into anything from none to six on a given night." if xl - xw > .6 else "On another night with the same chances this could have finished the other way.")}]
    hd = {k: int((sh.xg[sh.event_team_type == k] >= .15).sum()) for k in (sidew, lo)}; pw_ = {}
    for k in (sidew, lo):      # goals scored a man up
        pw_[k] = sum(1 for r in G.itertuples() if r.event_team_type == k and r.empty_net is not True and re.match(r"^\d+v\d+$", str(r.strength_state or "")) and int(str(r.strength_state).split("v")[0]) > int(str(r.strength_state).split("v")[1]))
    pr = {k: [float(sh.xg[(sh.event_team_type == k) & (sh.period == j)].sum()) for j in (1, 2, 3)] for k in (sidew, lo)}; j = int(np.argmax([abs(x - y) for x, y in zip(pr[sidew], pr[lo])]))
    bl.append({"p": f"The really good looks, shots that go in at least 15% of the time, were {hd[sidew]}-{hd[lo]}. The most one-sided stretch was the {['first', 'second', 'third'][j]} period, when {W if pr[sidew][j] > pr[lo][j] else L_} had {n1(max(pr[sidew][j], pr[lo][j]))} expected goals to {n1(min(pr[sidew][j], pr[lo][j]))}. " + (f"Power plays decided part of it: {W} scored {plural(pw_[sidew], 'goal')} a man up, {L_} {pw_[lo] or 'none'}." if pw_[sidew] > pw_[lo] else f"{cap(L_)} got {plural(pw_[lo], 'goal')} on the power play and {W} got {pw_[sidew] or 'none'}, so the winners did it at even strength." if pw_[lo] > pw_[sidew] else "The power plays canceled out." if pw_[sidew] else "Neither side scored on a power play.")})
    if win is not None:
        bl.append({"p": f"The goal that stood up was **{poss(str(win.event_player_1_name))}**, {'in overtime' if win.period > 3 else f'at {win.period_time} of the ' + {1: 'first', 2: 'second', 3: 'third'}[int(win.period)] + ' period'}" + (f", set up by {win.event_player_2_name}" if isinstance(win.event_player_2_name, str) and win.event_player_2_type == "Assist" else "") + "." + ("" if win.period > 3 else f" From there {W} were never caught.")})
    if gw is not None and gl is not None:
        gn = {int(k): v_ for k, v_ in d[["event_goalie_id", "event_goalie_name"]].dropna().drop_duplicates("event_goalie_id").values}
        say = lambda x, T: f"**{gn.get(int(x[0].player_id), x[0].player_name)}** stopped {int(x[0].saves)} of {int(x[0].shots_against)} for {T}, " + (f"{n1(abs(x[1]))} goals better than the shots he faced called for" if x[1] >= .15 else f"{n1(abs(x[1]))} goals worse than the shots he faced called for" if x[1] <= -.15 else "about what the shots he faced called for")
        gap = gw[1] - gl[1]; bl += [{"h": "In net"}, {"p": say(gw, W) + ". " + cap(say(gl, L_)) + ". " + (f"That's a gap of {n1(gap)} goals between the goalies in a game decided by {int(abs(hs - as_))}." if gap >= .8 else "The goalies weren't the difference." if abs(gap) < .5 else f"{cap(W)} won without getting the better goaltending." if gap < 0 else "It leaned their way a little.")}]
    if SK is not None:
        s = SK[SK.game_id == i].copy(); n = lambda c: pd.to_numeric(s[c], errors="coerce").fillna(0); s["gs"] = .75 * n("goals") + .625 * n("assists") + .075 * n("shots_on_goal") + .05 * n("blocked_shots") - .075 * n("pim") + .15 * n("plus_minus")
        full = {int(k): v for k, v in pd.concat([d[["event_player_1_id", "event_player_1_name"]].set_axis(["i", "n"], axis=1), d[["event_player_2_id", "event_player_2_name"]].set_axis(["i", "n"], axis=1)]).dropna().drop_duplicates("i").values}
        t_ = pd.concat([s[s.home_away == sidew].nlargest(4, "gs"), s[s.home_away == lo].nlargest(3, "gs")]); bl += [{"h": "Who did it"}, {"table": {"cols": ["Skater", "Team", "G", "A", "Shots", "+/-", "Ice time"], "rows": [[full.get(int(r.player_id), r.player_name), nm(D, w) if r.home_away == sidew else nm(D, l), str(int(r.goals)), str(int(r.assists)), str(int(r.shots_on_goal)), f"{int(r.plus_minus):+d}" if r.plus_minus else "0", str(r.toi)] for r in t_.itertuples()]}}]
        b = t_.iloc[0]; bl.append({"p": f"**{full.get(int(b.player_id), b.player_name)}** had the best all-round night for {W} by Game Score, which adds up goals, assists, shots, blocks, penalties and plus-minus: {plural(b.goals, 'goal')}, {plural(b.assists, 'assist')} and {plural(b.shots_on_goal, 'shot')} in {str(b.toi).split(':')[0]} minutes."})
    bl += [{"h": "What it means"}, before(D, "nhl", g), {"p": "BFS's ratings follow shots and chances more than the final score, because that's what carries over to the next game. " + (f"So {W} get credit for more than the two points here." if xw - xl > .6 else f"So this result does less for {W} than the standings do." if xl - xw > .6 else "So a night this even barely moves either team.")}]
    ti = pick(f"{gid}t", *([f"How {W} came from {abs(low)} down to beat {L_}"] if low <= -2 else [f"{cap(L_)} had the chances. {cap(W)} won anyway", f"How {W} beat {L_} with fewer chances"] if xl - xw > .6 else [f"How {W} beat {L_}, chance by chance", f"Where the {nm(D, w)}-{nm(D, l)} game was won", f"What decided the {nm(D, w)}-{nm(D, l)} game"]))
    return story(f"deep-nhl-game-{i}", "nhl", "deep", cap(ti), f"{int(max(hs, as_))}-{int(min(hs, as_))}: every goal, who had the better chances and what the goalies were worth.", bl, team=w, teams=[w, l], sub="game", fact=f"game-{i}", gid=str(gid))


# ---------------------------------------------------------------- football
def play(s):
    """nflverse's play text without the bookkeeping"""
    s = re.sub(r"^\(.*?\)\s*", "", str(s)); s = re.sub(r"\((?:Shotgun|No Huddle|No Huddle, Shotgun|Shotgun, No Huddle)\)\s*", "", s, flags=re.I); s = re.split(r"\s(?:\(|\[|The Replay|Penalty on|PENALTY on)", s)[0]; s = re.sub(r"\b\d{1,2}-(?=[A-Z])", "", s)
    s = re.sub(r"\b([A-Z][a-z]?)\.(?=[A-Z])", r"\1. ", s); return s.strip().rstrip(".")[:130]


def football(D, g, story, NOW, P, nmz):
    gid, t, h, a, hs, as_, p = g[:7]; w, l = (h, a) if hs > as_ else (a, h); d = P[P.game_id == str(gid)].sort_values("play_id")
    if len(d) < 100 or int(d.total_home_score.max()) != int(hs) or int(d.total_away_score.max()) != int(as_): return None
    inv = {"LAR": "LA", "WSH": "WAS"}; W, L_ = "the " + nm(D, w), "the " + nm(D, l); home = w == h; d = d.assign(ww=np.where(home, d.home_wp, 1 - d.home_wp)); ab = {h: d.home_team.iloc[0], a: d.away_team.iloc[0]}; aw, al = ab[w], ab[l]
    r = d[((d["pass"] == 1) | (d.rush == 1)) & d.epa.notna() & (d.qb_kneel != 1) & (d.qb_spike != 1)]
    def line(tm):
        x = r[r.posteam == tm]; ps = x[x["pass"] == 1]; ru = x[x["pass"] != 1]; third = x[x.down == 3]; to = int(d[d.posteam == tm].interception.fillna(0).sum() + d[(d.posteam == tm)].fumble_lost.fillna(0).sum())
        return {"n": len(x), "epa": x.epa.mean(), "pe": ps.epa.mean(), "re": ru.epa.mean(), "sr": (x.epa > 0).mean(), "big": int(((ps.yards_gained >= 20).sum()) + (ru.yards_gained >= 12).sum()), "t": (int(third.first_down.fillna(0).sum()), len(third)), "to": to, "yd": int(x.yards_gained.fillna(0).sum())}
    A, B_ = line(aw), line(al); swing = d[d.wpa.notna() & d.desc.notna()].assign(s=lambda x: np.where(x.posteam == aw, x.wpa, -x.wpa)); top = swing.reindex(swing.s.abs().sort_values(ascending=False).index).head(5).sort_values("play_id"); low = float(d.ww.min()); lowr = d.loc[d.ww.idxmin()] if d.ww.notna().any() else None
    q_ = {1: "1st", 2: "2nd", 3: "3rd", 4: "4th", 5: "OT"}; clk = lambda s: re.sub(r"^0(?=\d:)", "", str(s)); when_ = lambda x: f"{clk(x.time)} left in the {['first', 'second', 'third', 'fourth'][int(x.qtr) - 1]} quarter" if x.qtr <= 4 else f"{clk(x.time)} left in overtime"
    B = []
    for (qt, k), x in d[d.ww.notna() & d.game_seconds_remaining.notna() & (d.qtr <= 4)].assign(k=lambda z: (z.quarter_seconds_remaining // 180).clip(upper=4)).groupby(["qtr", "k"]): B.append((qt, -k, float(x.ww.iloc[-1]), x.iloc[-1]))
    B = [{"x": f"{q_[int(qt)]}", "v": round(100 * v - 50, 1), "tip": f"{when_(x)}: {nm(D, w)} {100 * v:.0f}% to win"} for qt, _, v, x in sorted(B, key=lambda z: (z[0], z[1]))]
    diff = {"through the air": (A["pe"] - B_["pe"]), "on the ground": (A["re"] - B_["re"])}; ed = max(diff, key=lambda k: diff[k]); tod = B_["to"] - A["to"]
    lede = f"**{cap(W)}** beat **{L_}** {int(max(hs, as_))}-{int(min(hs, as_))}. " + (f"With {when_(lowr)} they had a {pc(max(low, .01), 0)} chance." if low < .25 and lowr is not None else f"Per 100 plays {poss(W)} offense was {n1(abs(A['epa']) * 100, 0)} points {'above' if A['epa'] > 0 else 'below'} average, and {poss(L_)} was {n1(abs(B_['epa']) * 100, 0)} {'above' if B_['epa'] > 0 else 'below'}.")
    bl = [{"p": lede}, {"chart": {"type": "bars", "flow": 1, "title": f"{poss(nm(D, w))} chance to win, three minutes at a time", "y": "percentage points above or below 50%", "bars": B, "note": f"Above the line {nm(D, w)} were the likelier winner at that point, below it {nm(D, l)}. From nflverse's win probability model."}},
          {"h": "The five plays that moved it most"}, {"table": {"cols": ["When", "What happened", f"{poss(nm(D, w))} chance moved"], "rows": [[f"{q_[int(x.qtr)]} {clk(x.time)}", play(x.desc), f"{100 * x.s:+.0f}"] for x in top.itertuples()]}}]
    b = top.loc[top.s.abs().idxmax()]; bl.append({"p": f"The biggest single swing came with {when_(b)}: {play(b.desc)}. It moved {poss(W)} chance by {abs(100 * b.s):.0f} points{' the wrong way' if b.s < 0 else ''}. " + ("One play carried a lot of this game." if abs(b.s) >= .3 else "No one play decided it.")})
    f3 = lambda x: f"{x['t'][0]} of {x['t'][1]}"; e = lambda v: sg(v * 100, 0)
    bl += [{"h": "What was different"}, {"table": {"cols": ["", nm(D, w), nm(D, l)], "rows": [["Yards", str(A["yd"]), str(B_["yd"])], ["Points added per 100 plays", e(A["epa"]), e(B_["epa"])], ["... on passes", e(A["pe"]), e(B_["pe"])], ["... on runs", e(A["re"]), e(B_["re"])], ["Plays that helped", pc(A["sr"], 0), pc(B_["sr"], 0)], ["Big plays", str(A["big"]), str(B_["big"])], ["Third downs", f3(A), f3(B_)], ["Turnovers", str(A["to"]), str(B_["to"])]]}},
           {"p": f"The gap was widest {ed}: {e(A['pe'] if 'air' in ed else A['re'])} points per 100 plays for {W}, {e(B_['pe'] if 'air' in ed else B_['re'])} for {L_}. " + (f"{cap(W)} also won the turnovers, {B_['to']} to {A['to']}. A turnover is worth about four points on average, so that part alone covers around {4 * tod} of them." if tod > 0 else f"They did it while losing the turnovers, {A['to']} to {B_['to']}, which is hard to do." if tod < 0 else "Turnovers were even, so this came from ordinary downs.")},
           {"p": "**Points added** (expected points added) compares every play with what teams usually score from that down, distance and spot. A big play gains 20 yards or more through the air or 12 or more on the ground. A play that helped is one that left the offense better off than before it."}]
    Q = []; 
    for tm, T in ((aw, W), (al, L_)):
        x = r[(r.posteam == tm) & r.passer_player_id.notna()]
        if not len(x): continue
        i = x.passer_player_id.value_counts().index[0]; y = x[x.passer_player_id == i]; at = y[y.sack != 1]; Q.append((nmz.get(i, str(y.passer_player_name.iloc[0])), tm, int(at.complete_pass.fillna(0).sum()), int((at.pass_attempt == 1).sum()), int(at.yards_gained[at.complete_pass == 1].sum()), int(at.pass_touchdown.fillna(0).sum()), int(at.interception.fillna(0).sum()), float(y.epa.mean()), T))
    names = lambda idc, tm: r[(r.posteam == tm) & r[idc].notna()]
    rows = [[x[0], nm(D, w) if x[1] == aw else nm(D, l), f"{x[2]}-{x[3]}, {x[4]} yds, {x[5]} TD, {x[6]} INT", e(x[7])] for x in Q]
    for tm in (aw, al):
        for idc, lab in (("rusher_player_id", "carr"), ("receiver_player_id", "rec")):
            x = names(idc, tm)
            if not len(x): continue
            z = x.groupby(idc).yards_gained.sum().idxmax(); y = x[x[idc] == z]; y_ = int(y.yards_gained.sum()); k = len(y) if lab == "carr" else int(y.complete_pass.fillna(0).sum()); td = int((y.rush_touchdown if lab == "carr" else y.pass_touchdown).fillna(0).sum()); rows.append([nmz.get(z, "?"), nm(D, w) if tm == aw else nm(D, l), f"{k} {'carries' if lab == 'carr' else 'catches'}, {y_} yds, {td} TD", e(y.epa.mean())])
    dr = d[d.posteam.isin([aw, al])].dropna(subset=["fixed_drive"]).groupby("fixed_drive").agg(tm=("posteam", "first"), res=("fixed_drive_result", "last"), red=("drive_inside20", "max")); dr = dr[dr.res.notna() & ~dr.res.isin(["End of half"])]
    def ball(tm, T):
        x = dr[dr.tm == tm]; c = x.res.value_counts(); g = lambda *k: int(sum(c.get(q, 0) for q in k)); red = x[x.red == 1]; bits = [(g("Touchdown"), "touchdown", "touchdowns"), (g("Field goal"), "field goal", "field goals"), (g("Punt"), "punt", "punts"), (g("Turnover", "Opp touchdown"), "turnover", "turnovers"), (g("Turnover on downs"), "stop on fourth down", "stops on fourth down"), (g("Missed field goal"), "missed field goal", "missed field goals")]
        L = [f"{plural(n_, one_, many)}" for n_, one_, many in bits if n_]
        return f"{cap(T)} had {plural(len(x), 'full drive')}: {', '.join(L[:-1]) + ' and ' + L[-1] if len(L) > 1 else L[0] if L else 'nothing to show'}." + (f" They reached the red zone {plural(len(red), 'time')} and came away with {plural(int((red.res == 'Touchdown').sum()), 'touchdown')}." if len(red) else " They never got inside the 20.")
    safe = d[d.ww.notna()]; ov = safe[safe.ww < .9]; bl += [{"h": "Drive by drive"}, {"p": ball(aw, W) + " " + ball(al, L_)}]
    if len(ov) and len(ov) < len(safe): z = ov.iloc[-1]; bl.append({"p": f"{cap(W)} got past a 90% chance for good with {when_(z)}." + (" Until then it was still a game." if z.qtr >= 4 else " Everything after that was about holding on.")})
    bl += [{"h": "Who did it"}, {"table": {"cols": ["Player", "Team", "Line", "Points added per 100 plays"], "rows": rows}}]
    if len(Q) == 2:
        x, y = Q; bl.append({"p": f"**{x[0]}** was {'the better quarterback on the day' if x[7] > y[7] + .05 else 'level with the other quarterback' if abs(x[7] - y[7]) <= .05 else 'the second-best quarterback on the field, and won'}: {e(x[7])} points per 100 dropbacks, against {e(y[7])} for **{y[0]}**. An average starter is around zero to plus ten."})
    bl += [{"h": "What it means"}, before(D, "nfl", g)]
    ti = pick(f"{gid}t", *([f"{cap(W)} had a {pc(max(low, .01), 0)} chance. How they beat {L_}", f"How {W} came back against {L_}, play by play"] if low < .2 else [f"How {W} beat {L_}, play by play", f"The five plays that decided the {nm(D, w)}-{nm(D, l)} game", f"Where the {nm(D, w)}-{nm(D, l)} game was won"]))
    return story(f"deep-nfl-game-{gid}", "nfl", "deep", cap(ti), f"{int(max(hs, as_))}-{int(min(hs, as_))}: the win chances through the game, the plays that swung it and what was different.", bl, team=w, teams=[w, l], sub="game", fact=f"game-{gid}", gid=str(gid))


NC = ["game_id", "play_id", "home_team", "away_team", "posteam", "qtr", "time", "quarter_seconds_remaining", "game_seconds_remaining", "desc", "wpa", "home_wp", "epa", "pass", "rush", "qb_kneel", "qb_spike", "down", "first_down", "yards_gained", "interception", "fumble_lost", "sack", "complete_pass", "pass_attempt",
      "fixed_drive", "fixed_drive_result", "drive_inside20", "pass_touchdown", "rush_touchdown", "passer_player_id", "passer_player_name", "rusher_player_id", "receiver_player_id", "total_home_score", "total_away_score"]


_W = {}


def writer(sp, D, story, NOW):
    """how one finished game is written in this sport: f(game) -> story, or None without its play-by-play file (downloaded once a run)"""
    y = D["season"]
    if (sp, y) in _W: return _W[sp, y]
    f = None
    if sp in PBP:
        PB = S.sdv(PBP[sp], f"play_by_play_{y}", refresh=True)
        if PB is not None:
            from .stories import box, four
            from .deep_bb import PLAYERBOX
            BX, PL = box(sp, y), S.sdv(PLAYERBOX[sp], f"player_box_{y}"); f = lambda g: hoops(sp, D, g, story, NOW, PB, BX, PL, four)
    elif sp == "nhl":
        K, SK, GO = S.sdv("nhl_pbp_lite", f"play_by_play_lite_{y}", refresh=True), S.sdv("nhl_skater_boxscores", f"skater_box_{y}"), S.sdv("nhl_goalie_boxscores", f"goalie_box_{y}")
        if K is not None: f = lambda g: hockey(D, g, story, NOW, K, SK, GO)
    elif sp == "nfl":
        from .pranks import grab, nfl_people, NFLV
        P = grab(f"{NFLV}pbp/play_by_play_{y}.parquet", f"nflv_pbp_{y}.parquet", True, cols=NC)
        if P is not None: nmz = nfl_people().display_name.to_dict(); f = lambda g: football(D, g, story, NOW, P, nmz)
    _W[sp, y] = f; return f


def inside(sp, D, g, story, NOW):
    """the middle of a game story, for the upset pieces: how it went and who did it, without the opening and the part on what it means"""
    f = writer(sp, D, story, NOW) if sp in MAX else None; s = f(g) if f else None
    if not s: return []
    B = s["blocks"]; a = next(k for k, b in enumerate(B) if k and ("chart" in b or "table" in b)); z = next(k for k, b in enumerate(B) if b.get("h") == "What it means"); return [{"h": "How it happened"}] + B[a:z]


def game_stories(load, story, NOW, old):
    from .stories_soccer import season_over
    from .deep_check import deep_problem
    out = []; day = lambda x: pd.Timestamp(x).tz_convert(ET).date()
    for sp, most in MAX.items():
        try:
            D = load(sp)
            if not D or D.get("state") != "in" or season_over(D, 30): continue
            n = most - sum(1 for s in old if s.get("sport") == sp and s.get("sub") == "game" and day(s.get("first", s["at"])) == day(NOW)); L = games(D, sp, NOW, old, 3.5 if sp == "nfl" else 2.2)
            write = writer(sp, D, story, NOW) if n > 0 and L else None
            if write is None: continue
            for g in L[:8]:
                if n <= 0: break
                try: s = write(g)
                except Exception as e:
                    import traceback; traceback.print_exc(); S.STATS["fail"].append(f"game story {sp} {g[0]}: {e}"); s = None
                if s and not deep_problem(s): out.append(s); n -= 1
        except Exception as e:
            import traceback; traceback.print_exc(); S.STATS["fail"].append(f"game stories {sp}: {e}")
    return out
