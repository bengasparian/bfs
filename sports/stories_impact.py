"""What a player does that his own numbers don't show: one long piece a day for the NFL, the NBA and the NHL.

- NFL: hidden impact (sports/impact.py): how much better his team's passes and runs go with him on the field once everybody's own numbers are taken out, next to what his
  team did with and without him last season, play by play
- NBA: adjusted plus-minus (ridge regression on who was on the floor) against Box Plus/Minus: the part of a player's effect the box score misses, or makes up
- NHL: the chances a skater's team makes and gives up because he is on the ice (the same method, every five-on-five shift) against his points
The numbers say how much, never why. Where a piece gives reasons, it says they are the usual ones at the position, not something that was measured."""
import datetime, json, math, os
import numpy as np
from . import sources as S
from .stories_deep import pick, ordn, n1, sg, pc, plural, next_games, next_line, words, surname

POS1 = {"QB": "quarterback", "RB": "running back", "WR": "receiver", "TE": "tight end", "EDGE": "edge rusher", "IDL": "interior lineman", "LB": "linebacker", "CB": "cornerback", "S": "safety"}
OFF = ("QB", "RB", "WR", "TE")
WHY = {("WR", "r"): "a receiver usually helps the run by blocking downfield or by keeping a safety deep, so there is one man fewer near the line", ("WR", "p"): "a receiver who isn't thrown to usually helps a pass by drawing a second defender, or by clearing out a part of the field for somebody else",
       ("TE", "r"): "a tight end usually helps the run by blocking, which has no stat", ("TE", "p"): "a tight end who isn't thrown to usually helps a pass by blocking, or by holding a linebacker in the middle of the field",
       ("RB", "p"): "a running back usually helps the passing game by picking up a blitz, by making the play-action fake believable, or by pulling a linebacker toward him as an outlet", ("RB", "r"): "what is left for a running back after his own yards is mostly the runs of the other backs, and the fakes and blocks he makes for them",
       ("QB", "r"): "a quarterback usually helps the run by being a threat to keep the ball himself: one defender has to wait for him", ("QB", "p"): "what is left for a quarterback after his own passing numbers is the part they miss: the right check at the line, a throw away in place of a sack",
       ("EDGE", "p"): "an edge rusher usually helps the pass defense beyond his own pressures by drawing the double team or the extra blocker, which leaves somebody else alone", ("EDGE", "r"): "an edge rusher usually helps against the run by holding his side, so the back has to turn into the middle",
       ("IDL", "p"): "an interior lineman usually helps the pass rush beyond his own pressures by taking up two blockers, which frees the man next to him", ("IDL", "r"): "an interior lineman usually helps against the run by taking up two blockers, so a linebacker gets to the ball untouched. The linebacker gets the tackle",
       ("LB", "p"): "a linebacker usually helps the pass defense by taking away the middle of the field, which shows up as throws that never get made", ("LB", "r"): "a linebacker usually helps against the run beyond his own tackles by filling the right gap, so the runner goes where somebody else is waiting",
       ("CB", "p"): "a cornerback usually helps beyond his own coverage numbers by taking a receiver out of the play, so the throws go to somebody else", ("CB", "r"): "a cornerback usually helps against the run by being good enough alone that a safety can come down to the line",
       ("S", "p"): "a safety usually helps by being in the right place early, so the deep throw never gets tried", ("S", "r"): "a safety usually helps against the run by coming down to the line as an extra man"}


def nm(D, t): m = D["teams"][t]; return m["s"] if m.get("s") else m["n"]
def poss(n): return n + ("'" if n.endswith("s") else "'s")
def pct_(v, x): return float(np.mean([a < x for a in v]))
def share(p): return "nobody" if p >= .995 else f"{max(1, round(100 * (1 - p)))}%"


def history(old, sport, NOW, days=45):
    """players and teams this kind of piece was about lately, and today's piece"""
    age = lambda s: (NOW - datetime.datetime.fromisoformat(s.get("first", s["at"]))).total_seconds() / 86400; TD = NOW.strftime("%Y%m%d")
    L = [s for s in old if s.get("sport") == sport and s.get("sub") == "impact"]; today = next((s for s in L if str(s["id"]).endswith(TD)), None)
    return {str(s["player"]["id"]) for s in L if s is not today and s.get("player") and age(s) < days}, {s.get("team") for s in L if s is not today and age(s) < 14}, today


def ahead(D, t, sport, name):
    """where his team stands and what comes next"""
    m = D["teams"][t]; nx = next_line(D, t, sport)
    return {"p": f"The {nm(D, t)} are {m['rec']} and {ordn(m['rk'])} in BFS Power." + (f" {nx}" if nx else "")}


# ---------------------------------------------------------------- football
def nfl(D, J, R, story, NOW, old):
    """J: data/lineup_nfl.json, R: data/pr_nfl.json"""
    if not J or not R or J["season"] != D["season"]: return None
    P, on = J["p"], J.get("on") or {}; C = {c["k"]: i for i, c in enumerate(R["cols"])}
    if "hid" not in C: return None
    used, teams, today = history(old, "nfl", NOW); wk = max((m["gp"] for m in D["teams"].values()), default=0); by = {}
    for i, p in P.items(): by.setdefault(p[1], []).append(.6 * p[3] + .4 * p[4]) if p[5] >= 500 else None
    ST = {}; cand = []
    for p in R["players"]:
        i, g = p["i"], p["g"]; q = P.get(i); t = p.get("ti")
        if g not in POS1 or not q or q[5] < 500 or not p.get("rp") or i not in on: continue
        t = next((k for k in (t, p["t"]) if k in D["teams"]), None)
        if not t or p.get("out") or not p.get("sq", 1): continue
        h = .6 * q[3] + .4 * q[4]; z = (h - np.mean(by[g])) / np.std(by[g]); o = on[i]
        # the two ways of looking at it have to agree: the calculation and last season's plain with-and-without
        s = 1 if g in OFF else -1; plain = s * (.6 * (o[0] - o[1]) + .4 * (o[2] - o[3]))
        if (today and str(today["player"]["id"]) != str(p.get("e") or i)) or (not today and (str(p.get("e") or i) in used or t in teams)): continue
        if z < 1 or plain < 2 or h < .25: continue
        cand.append((z + min(plain, 15) / 15 + (.5 if p["rp"] <= 40 else 0) + (.3 if g in ("WR", "TE", "RB", "IDL") else 0), p, q, t, h, o))
    if not cand: return None
    _, p, q, t, h, o = max(cand, key=lambda c: c[0]); g = p["g"]; me = p["n"]; sn = surname(me); off = g in OFF; T = nm(D, t); s = 1 if off else -1
    ip, ir = q[3], q[4]; more = "r" if ir * .4 > ip * .6 else "p"; season = J["on_season"]; L = sorted(((.6 * x[3] + .4 * x[4], x, i) for i, x in P.items() if x[1] == g and x[5] >= 500), key=lambda x: -x[0]); rk = next(k for k, x in enumerate(L, 1) if x[2] == p["i"])
    tm = {x["i"]: x["t"] for x in R["players"]}; unit = "offense" if off else "defense"; gain = lambda x: f"{n1(abs(x))} points per 100"
    dP, dR = o[0] - o[1], o[2] - o[3]; good = lambda d: s * d > 0
    st = [(R["cols"][k]["n"], R["cols"][k]["d"], v) for k, v in enumerate(p["st"]) if v is not None and R["cols"][k]["k"] not in ("hid", "mt", "foe")][:5]
    bl = [{"p": f"**{me}** is the {ordn(p['rp'])}-ranked {POS1[g]} in BFS's player rankings, and that list looks mostly at what he does himself. This is about the other part: what happens to everybody else on the {T} {unit} because he's out there."},
          {"p": f"BFS calls it **hidden impact**. Take every pass and run, note who is on the field, and take out what the players' own numbers explain. What is still left over, play after play, belongs to somebody. {poss(sn) if sn else 'His'} share is **{sg(h, 2)} points per 100 plays**, {ordn(rk)} among the {len(L)} {POS1[g]}s with enough plays to judge."},
          {"stats": [[a, f"{v:.{d}f}" if d else f"{int(v):,}", "this season"] for a, d, v in st] + [["Hidden impact", sg(h, 2), "points per 100 plays"]]},
          {"h": f"The {T if len(T) else 'team'} with him and without him"},
          {"p": f"Start with the plain version. In {season}, his team ran {o[4]:,} plays with {sn} on the field and {o[5]:,} without him. " +
                (f"Passes went {gain(dP)} better with him, and runs {gain(dR)} better." if good(dP) and good(dR) else f"Passes went {gain(dP)} better with him; runs went {gain(dR)} worse." if good(dP) else f"Runs went {gain(dR)} better with him; passes went {gain(dP)} worse.") +
                ("" if off else " (For a defense, better means the other team gained less.)")},
          {"chart": {"type": "dumbbell", "title": f"{me}: expected points per 100 plays, without him and with him ({season})", "unit": "", "legend": ["Without him", "With him"], "rows": [{"k": "Passes", "a": o[1], "b": o[0], "good": "high" if off else "low"}, {"k": "Runs", "a": o[3], "b": o[2], "good": "high" if off else "low"}],
                     "note": "Expected points added per 100 plays, against the league's average play of that kind. " + ("Higher is better for an offense." if off else "Lower is better for a defense.")}},
          {"p": "That gap can't be handed to him as it is. Starters play with other starters, backups come in when a game is already decided, and a teammate's injury can sit in the same stretch of games. So the real calculation looks at all 22 players on every play at once, over the last two seasons and this one, and only counts what the others can't explain. The answer is always much smaller than the plain gap, and that's how it should be."},
          {"h": "Where it shows"},
          {"p": f"Split in two, his hidden impact is **{sg(ip, 2)} on passes** and **{sg(ir, 2)} on runs** (points per 100 plays of each kind). " + (f"The bigger part is on {'runs' if more == 'r' else 'passes'}. " if abs(ip * .6 - ir * .4) > .12 else "It's close to even. ") +
                f"The numbers can't say why. The usual reason at his position: {WHY[g, more]}."},
          {"table": {"cols": [f"Hidden impact, {POS1[g]}s", "Team", "On passes", "On runs", "Together"], "rows": [[f"{k}. {x[0]}", tm.get(i) or "–", sg(x[3], 2), sg(x[4], 2), sg(v, 2)] for k, (v, x, i) in enumerate(L[:8], 1)] + ([[f"{rk}. {me}", p["t"], sg(ip, 2), sg(ir, 2), sg(h, 2)]] if rk > 8 else [])}},
          {"h": "How much to trust it"},
          {"p": "It's a small number on purpose. A player with few plays is held close to zero, and even the best are worth well under two points per 100 plays. What makes it worth looking at is that it repeats. BFS worked it out after each season from 2018 to 2024 and then watched the next one: knowing it made it easier to say how a team's running game would do in every one of the 7 next seasons, and its passing game in 5 of 7."},
          {"p": (f"For scale: at a normal {POS1[g]}'s share of the snaps it adds up to roughly {n1(max(.1, h / 100 * 55), 1)} points a game that no stat line mentions." if h / 100 * 55 >= .05 else "") + (f" His own numbers still matter far more, and they are why BFS has him {ordn(p['rp'])} at his position." if p["rp"] <= 25 else f" It doesn't make him a star. BFS has him {ordn(p['rp'])} at his position, because his own numbers count for much more.")},
          ahead(D, t, "nfl", me)]
    ti = pick(p["i"] + NOW.strftime("%Y%m"), f"What {me} does for the {T} that no stat line shows", f"The {T} are better when {me} is out there. Here's how much", f"The part of {poss(me)} game that isn't in the box score")
    return story(f"deep-nfl-impact-{p['i']}-{NOW.strftime('%Y%m%d')}", "nfl", "deep", ti, f"His own stats are taken out, his teammates' too. What's left is {sg(h, 2)} points per 100 plays, {ordn(rk)} among {POS1[g]}s.", bl, team=t, sub="impact", fact=f"impact-{p['i']}", player={"id": str(p.get("e") or p["i"]), "n": me, **({"hs": f"https://a.espncdn.com/i/headshots/nfl/players/full/{p['e']}.png"} if p.get("e") else {})})


# ---------------------------------------------------------------- basketball
def nba(D, R, ADV, story, NOW, old, sdv):
    """box score against scoreboard: the players whose teams do much better, or no better, than their box scores say"""
    d = sdv("nba_player_impact", f"nba_player_impact_{D['season']}")
    if d is None or not R: return None
    from .pranks import nk
    d = d[d.season_type.eq("Regular Season")].sort_values("min"); d = d.assign(k=d.player_name.map(nk)).drop_duplicates("k", keep="last").set_index("k"); lim = max(300, .45 * float(d["min"].nlargest(150).median())); d = d[d["min"] >= lim]
    if len(d) < 80: return None
    used, teams, today = history(old, "nba", NOW); z = lambda c: (d[c] - d[c].mean()) / d[c].std()
    d = d.assign(gap=z("adj_rapm") - z("bpm"), rk_r=d.adj_rapm.rank(ascending=False).astype(int), rk_b=d.bpm.rank(ascending=False).astype(int)); up = NOW.date().toordinal() % 3 != 0; N = len(d); C = {c["k"]: i for i, c in enumerate(R["cols"])}; cand = []
    for p in R["players"]:
        if p["i"] not in d.index or not p.get("e") or p.get("out"): continue
        r = d.loc[p["i"]]; t = p.get("ti")
        if t not in D["teams"]: continue
        if today:
            if str(today["player"]["id"]) != str(p["e"]): continue
            up = "box score misses" in today["dek"]
        elif str(p["e"]) in used or t in teams: continue
        if up and not (r.gap > .8 and r.adj_rapm > 1.5 and r.rk_r <= 60 and r.rapm > 0): continue      # the raw scoreboard has to agree
        if not up and not (r.gap < -.8 and r.rk_b <= 70 and r.rapm < .5): continue
        cand.append(((r.gap if up else -r.gap) + (.4 if (p.get("rk") or 999) <= 100 else 0) + min(p["st"][C["mpg"]] or 0, 36) / 60, p, r, t))
    if not cand: return None
    _, p, r, t = max(cand, key=lambda c: c[0]); me = p["n"]; sn = surname(me); T = nm(D, t); v = lambda k: p["st"][C[k]]; dd, oo = float(r.d_adj_rapm), float(r.o_adj_rapm); side = "defense" if dd - float(r.dbpm) > oo - float(r.obpm) else "offense"
    if not up: side = "defense" if dd - float(r.dbpm) < oo - float(r.obpm) else "offense"
    A = (ADV or {}).get("players", {}).get(str(p["e"]), {}).get("s", {}); W = d.sort_values("gap", ascending=not up).head(8); tm = {x["i"]: (x["n"], x["t"]) for x in R["players"]}
    line = f"{n1(v('pts'))} points, {n1(v('reb'))} rebounds and {n1(v('ast'))} assists in {n1(v('mpg'))} minutes"
    bl = [{"p": f"**{me}** averages {line}. " + (f"Box Plus/Minus, which turns a box score like that into one number, has him {ordn(r.rk_b)} of the {N} players with enough minutes. The scoreboard has him {ordn(r.rk_r)}." if up else f"Box Plus/Minus, which turns a box score like that into one number, likes him: {ordn(r.rk_b)} of the {N} players with enough minutes. The scoreboard has him {ordn(r.rk_r)}.")},
          {"p": (f"The scoreboard here means what happens to the {T} while he's playing. " + ("When it says a lot more than the box score, a player is doing things nobody writes down." if up else "When it says a lot less than the box score, his numbers aren't turning into points for his team the way they usually do."))},
          {"stats": [["Box Plus/Minus", sg(r.bpm), f"{ordn(r.rk_b)} of {N}"], ["Adjusted plus-minus", sg(r.adj_rapm), f"{ordn(r.rk_r)} of {N}"], ["Points", n1(v("pts")), "a game"], ["Minutes", n1(v("mpg")), "a game"]]},
          {"h": "The box score against the scoreboard"},
          {"chart": {"type": "dumbbell", "title": f"{me}: what his box score says and what the scoreboard says (points per 100 possessions)", "unit": "", "legend": ["Box Plus/Minus", "Adjusted plus-minus"], "rows": [{"k": "Offense", "a": round(float(r.obpm), 1), "b": round(oo, 1), "good": "high"}, {"k": "Defense", "a": round(float(r.dbpm), 1), "b": round(dd, 1), "good": "high"}, {"k": "Together", "a": round(float(r.bpm), 1), "b": round(float(r.adj_rapm), 1), "good": "high"}],
                     "note": "Points per 100 possessions better than an average player. Adjusted plus-minus takes out who else was on the floor, for both teams."}},
          {"p": f"The difference is biggest on **{side}**. " + ({("defense", True): "A box score counts steals, blocks and rebounds and nothing else a defender does. Staying in front of his man, being early to help, calling out a screen, taking away a shot so it never goes up: all of that only shows as the other team scoring less.",
                                                                    ("offense", True): "A box score counts the shot and the last pass. A screen that frees a shooter, a cutter who takes a defender with him, a shooter nobody dares to leave: all of that only shows as his team scoring more.",
                                                                    ("defense", False): "Steals, blocks and rebounds can look good while the shots he gives up go in. A gamble for a steal that misses isn't in any box score, and neither is the open three it leaves behind.",
                                                                    ("offense", False): "Points and assists count the same whether or not they were the team's best chance. A shot he makes can still replace a better one, and a player defenders don't have to leave their spot for makes everybody else's shot a little harder."}[side, up]) + " Those are the usual reasons. The numbers say how much, not which."},
          {"h": "How the calculation works"},
          {"p": f"Raw plus-minus is unfair: play with four stars and it flatters you. So every stretch of every game goes into one calculation with all ten players on the floor, and it finds the values that fit best for everybody at once. It needs a lot of basketball to settle; {sn} has played {int(r['min']):,} minutes this season."},
          {"table": {"cols": ["The box score misses the most" if up else "The box score flatters the most", "Team", "Box Plus/Minus", "Adjusted plus-minus"], "rows": [[tm.get(i, (x.player_name, x.team_abbreviation))[0], tm.get(i, (x.player_name, x.team_abbreviation))[1], f"{sg(x.bpm)} ({ordn(x.rk_b)})", f"{sg(x.adj_rapm)} ({ordn(x.rk_r)})"] for i, x in W.iterrows()]}},
          {"h": "Which one should you believe?"},
          {"p": "Both, a bit. A box score settles down fast: a month of games says a lot. Plus-minus is noisier, because a few hot weeks by the other team's shooters land on whoever was out there. BFS's own player rating uses a mix, and that mix was chosen because it called later seasons best, better than either one alone."},
          {"p": f"There's a second check. When BFS lets a team's rating move with this kind of evidence during a season, its win chances get better: over {6153:,} games from five seasons the formula had never seen, the picks went from 67.1% to 67.3% right and the chances were sharper in every one of the five. So the scoreboard knows something. It isn't a lot, and it's real."},
          {"p": f"All of it together puts {sn} **{ordn(p['rk'])}** in BFS's player rankings right now" + (f", {ordn(p['rp'])} among {'guards' if p['g'] == 'G' else 'forwards' if p['g'] == 'F' else 'centers'}" if p.get("rp") else "") + ". " + ("If you only looked at his box score, you'd have him lower." if up else "If you only looked at his box score, you'd have him higher.")} if p.get("rk") else {"p": "BFS's player rankings put the two together."},
          ahead(D, t, "nba", me)]
    ti = pick(p["i"] + NOW.strftime("%Y%m"), *((f"{poss(me)} box score is missing something", f"What {me} does for the {T} that nobody writes down", f"The scoreboard likes {me} a lot more than his stats do") if up else (f"{poss(me)} numbers look better than the {T} do with him", f"Why {poss(me)} box score may be flattering him", f"The scoreboard isn't as sure about {me} as his stats are")))
    dek = f"{ordn(r.rk_b)} by box score, {ordn(r.rk_r)} by what happens on the scoreboard. " + ("What the box score misses, and how far to trust it." if up else "Where the difference comes from, and how far to trust it.")
    return story(f"deep-nba-impact-{p['e']}-{NOW.strftime('%Y%m%d')}", "nba", "deep", ti, dek, bl, team=t, sub="impact", fact=f"impact-{p['e']}", player={"id": str(p["e"]), "n": me, "hs": f"https://a.espncdn.com/i/headshots/nba/players/full/{p['e']}.png"})


# ---------------------------------------------------------------- hockey
def nhl(D, R, story, NOW, old):
    if not R: return None
    C = {c["k"]: i for i, c in enumerate(R["cols"])}; v = lambda p, k: p["st"][C[k]]; used, teams, today = history(old, "nhl", NOW); md = max((m["gp"] for m in D["teams"].values()), default=0)
    L = [p for p in R["players"] if p["g"] in "FD" and v(p, "gp") and v(p, "gp") >= .55 * md and None not in (v(p, "xo_"), v(p, "xd_"), v(p, "p")) and (v(p, "toi") or 0) >= 11]
    if len(L) < 150: return None
    for g in "FD":
        Q = [p for p in L if p["g"] == g]; ice = [v(p, "xo_") + v(p, "xd_") for p in Q]; pts = [v(p, "p") / v(p, "gp") for p in Q]
        for p, i, x in zip(Q, ice, pts): p["_i"], p["_p"], p["_n"], p["_ri"], p["_rp"] = i, x, len(Q), 1 + sum(a > i for a in ice), 1 + sum(a > x for a in pts)
    cand = [(pct_([q["_i"] for q in L if q["g"] == p["g"]], p["_i"]) * 1.6 - pct_([q["_p"] for q in L if q["g"] == p["g"]], p["_p"]) + (.15 if (p.get("rp") or 999) <= 60 else 0), p) for p in L if p.get("e") and not p.get("out") and p["_i"] > .15 and p["_ri"] <= .12 * p["_n"] and p["_rp"] >= .3 * p["_n"] and p.get("ti") in D["teams"]
            and (str(today["player"]["id"]) == str(p["e"]) if today else str(p["e"]) not in used and p["ti"] not in teams)]
    if not cand: return None
    _, p = max(cand, key=lambda c: c[0]); t = p["ti"]; me = p["n"]; sn = surname(me); T = nm(D, t); who = "forward" if p["g"] == "F" else "defenseman"; whos = "forwards" if p["g"] == "F" else "defensemen"; xo, xd = v(p, "xo_"), v(p, "xd_"); night = p["_i"] / 60 * v(p, "toi") * .8
    top = sorted((q for q in L if q["g"] == p["g"]), key=lambda q: -q["_i"])[:8]; side = "defense" if xd > xo + .06 else "attack" if xo > xd + .06 else "both"
    bl = [{"p": f"**{me}** has {int(v(p, 'g'))} goals and {int(v(p, 'a'))} assists in {int(v(p, 'gp'))} games. That's {ordn(p['_rp'])} in points a game among the {p['_n']} {whos} who play regularly, and it's where most people stop looking."},
          {"p": f"Look at what happens on the ice while he's out there and he's **{ordn(p['_ri'])}**. At five-on-five the {T} make more of their chances and give up fewer because of him: {sg(p['_i'], 2)} expected goals per 60 minutes, with his linemates and opponents taken out."},
          {"stats": [["Goals", f"{int(v(p, 'g'))}", ""], ["Assists", f"{int(v(p, 'a'))}", ""], ["Attack", sg(xo, 2), "expected goals per 60"], ["Defense", sg(xd, 2), "expected goals per 60"], ["Ice time", n1(v(p, "toi")), "minutes a game"]]},
          {"h": "What he's worth at each end"},
          {"chart": {"type": "cbar", "title": f"{me}: expected goals per 60 minutes at five-on-five, compared with an average skater", "d": 2, "rows": [{"k": "Attack", "v": round(xo, 2)}, {"k": "Defense", "v": round(xd, 2)}, {"k": "Together", "v": round(p["_i"], 2)}], "note": "Attack: chances his team makes because he is on the ice. Defense: chances the other team doesn't get. To the right helps his team."}},
          {"p": {"defense": "Most of it is at his own end. The best defensive shift in hockey is one where nothing happens, and nothing happening doesn't get a stat. A blocked shot is counted; standing in the lane so the pass never comes isn't. Neither is a clean first pass out of the zone, which ends more chances than any hit.",
                 "attack": "Most of it is at the other end. A goal gets a scorer and at most two helpers. The man who won the puck back, the one who carried it in, and the one who stood in front of the goalie get nothing, and neither does the skater whose defender couldn't leave him.",
                 "both": "It's split about evenly between the two ends. He helps his team keep the puck in the right half of the rink, which is the quietest useful thing a skater can do."}[side] + " That's how it usually works; the numbers say how much, not which."},
          {"p": f"Over a normal night of his ice time that adds up to about {n1(max(night, .01), 2)} goals. It sounds like nothing. Over 84 games it's around {n1(night * 84, 0)}, and BFS counts roughly six goals as one win in the standings."},
          {"h": "How do you separate one skater from four others?"},
          {"p": f"You look at the shifts where the others are different. Lines change, partners get hurt, coaches shuffle. Every five-on-five shift of the season goes into one calculation with all ten skaters in it, and it finds the values that fit best for all of them at once. Expected goals are used in place of goals, because a hot goalie can hide a good shift for weeks. A skater with few minutes is held close to zero."},
          {"table": {"cols": [f"Best on-ice impact, {whos}", "Team", "Points", "Attack", "Defense", "Together"], "rows": [[f"{k}. {q['n']}", q["t"], f"{int(v(q, 'p'))}", sg(v(q, "xo_"), 2), sg(v(q, "xd_"), 2), sg(q["_i"], 2)] for k, q in enumerate(top, 1)] + ([[f"{p['_ri']}. {me}", p["t"], f"{int(v(p, 'p'))}", sg(xo, 2), sg(xd, 2), sg(p["_i"], 2)]] if p["_ri"] > 8 else [])}},
          {"h": "Does it mean anything for the standings?"},
          {"p": "It does. BFS adds these numbers up for whoever is in the lineup, together with finishing, passing and goaltending, and puts the total next to a team's results. Over 13,304 games since 2015-16, each season called without knowing it, the picks went from 59.2% to 59.7% right. In hockey, where a coin gets half of them, that's a real step. It also ranked the teams closer to how the rest of the season went."},
          {"p": "The award voters have caught on as well. Of the last 12 Norris Trophy winners, BFS would have named 7 without this kind of number and names 11 with it."} if p["g"] == "D" else {"p": "What it can't tell you is whether he'd do the same on another team. The calculation takes out his linemates' quality. It can't take out a coach who only sends him over the boards in the right spots."},
          ({"p": f"BFS's own list puts everything together, points included, and has him **{ordn(p['rp'])}** among {whos} right now."} if p.get("rp") else {"p": "BFS's own player list puts everything together, points included."}), ahead(D, t, "nhl", me)]
    for q in L: [q.pop(k, None) for k in ("_i", "_p", "_n", "_ri", "_rp")]
    ti = pick(p["i"] + NOW.strftime("%Y%m"), f"{me} doesn't score much. The {T} are better with him anyway", f"The {T} {who} whose best work never makes the scoresheet", f"What {me} does for the {T} between the goals")
    return story(f"deep-nhl-impact-{p['e']}-{NOW.strftime('%Y%m%d')}", "nhl", "deep", ti, bl[1]["p"].split("**")[0].strip() and f"His points are ordinary. What happens on the ice around him isn't.", bl, team=t, sub="impact", fact=f"impact-{p['e']}", player={"id": str(p["e"]), "n": me, "hs": f"https://a.espncdn.com/i/headshots/nhl/players/full/{p['e']}.png"})


def impact_stories(load, story, NOW, old):
    from .stories_soccer import season_over
    out = []
    for sp in ("nfl", "nba", "nhl"):
        try:
            D = load(sp)
            if not D or D.get("state") != "in" or season_over(D, 5): continue
            R = load(f"pr_{sp}"); s = nfl(D, load("lineup_nfl"), R, story, NOW, old) if sp == "nfl" else nba(D, R, load("adv_nba"), story, NOW, old, S.sdv) if sp == "nba" else nhl(D, R, story, NOW, old)
            if s and words(s) >= 330: out.append(s)
        except Exception as e:
            import traceback; traceback.print_exc(); S.STATS["fail"].append(f"impact story {sp}: {e}")
    return out
