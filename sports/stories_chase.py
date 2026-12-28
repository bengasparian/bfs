"""Record Watch and award-case stories.

- chase: a player on pace for a league record, or for the best season BFS has on file: where he stands, what he needs, the honest chance he
  gets there, how he compares with the man who holds it, and what else he leads the league in (sports/chase.py, sports/records.json)
- case: the best season in the league by BFS's Best Season list, next to the award the voters are leaning toward giving somebody else
Every number is computed here; the few BFS can't compute (route counts) are in records.json with who counted them.
"""
import datetime
from . import races as R, chase as Q, awards_live as A
from .awards_live import season, past, who as ident, line, slab
from .stories_deep import pick, surname

HEAD = {"nfl": "nfl", "nba": "nba", "wnba": "wnba", "nhl": "nhl", "mlb": "mlb"}
LG = {"nfl": "the NFL", "nba": "the NBA", "wnba": "the WNBA", "nhl": "the NHL", "mlb": "baseball"}
NUM = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"]
TRIPLE = (("rec", "catches"), ("cy", "receiving yards"), ("ctd", "touchdown catches"))
listed = lambda L: L[0] if len(L) == 1 else " and ".join(L) if len(L) == 2 else ", ".join(L[:-1]) + " and " + L[-1]
poss = lambda n: n + ("'" if n.endswith("s") else "'s")
word = lambda n: NUM[n] if n < 10 else str(n)
gms = lambda n: f"{word(n)} game{'' if n == 1 else 's'}"
pc = lambda p: "better than 99%" if p > .99 else "under 1%" if p < .01 else f"{p * 100:.0f}%"


def num(x, d=0):
    x = round(float(x) + 1e-9, d); return f"{x:,.{d}f}" if d and x != int(x) else f"{int(x):,}"


def table(sp):
    y = season(sp); t = R.TABLE[sp](sp, y)          # the files sports.leaders fetched a few minutes ago
    if t is None or t.empty: return y, None
    if sp == "mlb":
        from .pranks import mlb_names
        t = t[(t.pa > 60) | (t.ip > 15)]; N = mlb_names(list(t.index)); t = t.assign(n=t.index.map(lambda i: N.get(str(i), "")))
    return y, t


def found(sp, t, full):
    """every chase worth a story: {player: [(score, stat, row...)]}"""
    out = {}
    for s, (label, unit, _, avg, d) in Q.STAT[sp].items():
        H = (Q.REF.get(sp) or {}).get(s); c = Q.col(sp, s)
        if not H: continue
        for i, r in Q.eligible(sp, s, t).nlargest(3, c).iterrows():
            now, gp, tg = float(r[c]), int(r.get("gp", r.tg)), int(r.tg); pace, exp, _ = Q.project(sp, s, now, gp, tg, full); q = lambda v: Q.chance(v, sp, s, now, gp, tg, full)
            rec = H.get("rec"); b = H["best"][0]; pr = q(rec[0]) if rec else 0; pb = q(b[0]); done = bool(rec) and not avg and now > rec[0]
            if done or pr >= .05 or (rec and pace >= .97 * rec[0]): sc = 3 + pr
            elif pace > b[0] and pb >= .2: sc = 1 + pb
            else: continue
            out.setdefault(i, []).append({"sc": sc, "s": s, "now": now, "gp": gp, "tg": tg, "pace": pace, "exp": exp, "pr": pr, "pb": pb, "rec": rec, "best": H["best"], "since": H["since"], "done": done, "label": label, "unit": unit, "avg": avg, "d": d, "wk": H.get("wk"), "r": r})
    order = list(Q.STAT[sp]); return {i: sorted(L, key=lambda x: (-int(x["sc"]), order.index(x["s"]))) for i, L in out.items()}      # a record first, then the bigger stat


def yr(sp, y): return str(y) if sp in ("nfl", "mlb", "wnba") else f"{y - 1}-{str(y)[2:]}"


def weekly(sp, y, pid, s):
    """his running total after each of his team's games (the NFL only)"""
    cl = {"cy": ["receiving_yards"], "rec": ["receptions"], "ctd": ["receiving_tds"], "ry": ["rushing_yards"], "rtd": ["rushing_tds"], "scr": ["receiving_yards", "rushing_yards"], "py": ["passing_yards"], "ptd": ["passing_tds"], "sk": ["def_sacks"]}[s]
    d = R.nfl_games(y); d = d[(d.season_type == "REG") & (d.player_id == pid)].sort_values("week"); return [float(sum(x[c] for c in cl if x[c] == x[c])) for _, x in d.iterrows()]


def run(v):
    o, t = [], 0
    for x in v: t += x; o.append(round(t, 1))
    return o


def next_line(D, tid):
    g = next((g for g in (D or {}).get("next") or [] if tid in (g["h"], g["a"]) and g.get("state") != "post"), None)
    if not g: return ""
    o = g["a"] if g["h"] == tid else g["h"]; m = D["teams"].get(o) or {}; return f" Next up: {'the ' + m['s'] if m.get('s') else m.get('n', 'the next opponent')} {'at home' if g['h'] == tid else 'on the road'}."


def write_chase(sp, y, t, i, L, D, X, story, NOW, full):
    x = L[0]; r = x["r"]; who = ident(sp)(i, r); n = who["n"] or r.n; sur = surname(n); u, d = x["unit"], x["d"]; left = max(0, full - x["tg"]); rec = x["rec"] if x["sc"] >= 3 else None
    b = x["best"][0]; target = rec or [b[0], b[1], b[2], b[3]]; hold = target[1]; when = yr(sp, target[2]); same = R.key(hold) == R.key(n) or (sp == "nhl" and R.ikey(hold) == R.ikey(n)); key = f"{sp}-{i}-{x['s']}-{NOW.isocalendar()[1]}"; bl = []
    since = f"since at least {yr(sp, x['since'])}"; T = f"**{num(x['now'], d)}**"; holdp = "his own" if same else poss(hold); lg = LG[sp]
    # ---- the lead
    if x["done"]:
        title = f"{n} has broken the {lg.replace('the ', '')} record for {x['label']}"; dek = f"{num(x['now'], d)} and counting. {hold} held it at {num(target[0], d)}, from {when}."
        bl.append({"p": f"The record is gone. **{n}** ({who['tm']}) has {T} {u} this season, past {holdp} {num(target[0], d)} from {when}" + (f", with {gms(left)} still to play." if left else ".")})
    elif x["avg"]:
        title = pick(key, f"{n} is averaging {num(x['now'], 1)} {u}. How rare is that?", f"Nobody has done what {n} is doing in a long time"); dek = f"{num(x['now'], 1)} {u} would be the most in {lg} {since}."
        bl.append({"p": f"**{n}** ({who['tm']}) is averaging **{num(x['now'], 1)}** {u} through {x['gp']} games. If it holds, it's the highest average in {lg} {since}, ahead of {holdp} {num(b[0], 1)} in {yr(sp, b[2])}."})
        bl.append({"p": f"Will it hold? BFS puts the chance that he finishes above {num(b[0], 1)} at **{pc(x['pb'])}**. Leaders at this point of a season usually keep about {Q.REF[sp][x['s']]['fit'][0] * 100:.0f}% of their pace the rest of the way, and his expected finish is {num(x['exp'], 1)}."
                   + (f" The all-time record is out of reach for anybody: {target_all(x)}." if x.get("rec") else "")})
    else:
        need = target[0] - x["now"]; needg = need / max(1, left); rate = x["now"] / x["tg"]; what = "the record" if rec else f"the best total on BFS's files"
        title = (pick(key, f"{n} needs {num(need + (0 if d else 1), d)} more {u} for the record. {word(left).capitalize()} game{'' if left == 1 else 's'} left", f"{n} is chasing {holdp} record, and the math is close" if .25 < x["pr"] < .75 else f"{poss(n)} run at {holdp} record: what it will take")
                 if rec else f"{n} is on pace for {num(x['pace'], d)} {u}. {holdp.capitalize() if same else holdp} {num(b[0], d)} is the most {since}")
        dek = f"{num(x['now'], d)} {x['label'] if x['s'] != 'dpts' else 'points'} in {x['tg']} team games. {hold} had {num(target[0], d)} in {when}." if not same else f"{num(x['now'], d)} {u} in {x['tg']} team games, ahead of even his own best."
        bl.append({"p": f"**{n}** ({who['tm']}) has {T} {u} with {gms(left)} to go. {'The ' + lg.replace('the ', '') + ' record' if rec else 'The most in any season ' + since} is {holdp} {num(target[0], d)}, from {when}."})
        bl.append({"p": (f"To pass it he needs {num(need + (0 if d else 1), d)} more, or {num(needg, 1)} a game. He has averaged {num(rate, 1)}. " if need > 0 else "He is already past it. ")
                   + f"A straight-line pace takes him to {num(x['pace'], d)}, but leaders usually cool off a little late in a season, so BFS expects about {num(x['exp'], d)} and gives him a **{pc(x['pr'] if rec else x['pb'])}** chance to get there.{next_line(D, who.get('tid'))}"})
        if not rec and x.get("rec"): bl.append({"p": f"The all-time record is a different matter: {target_all(x)}."})
    # ---- against the man who holds it, game by game
    wk = x.get("wk"); mine = weekly(sp, y, i, x["s"]) if sp == "nfl" and wk else None
    if mine and not same and rec:
        a, h = run(mine), run(wk["g"]); g = min(len(a), len(h)); gap = a[g - 1] - h[g - 1]
        bl += [{"h": f"{sur} against {surname(hold)}, game by game"},
               {"p": f"After {len(a)} games played, {sur} has {num(a[-1], d)}. {surname(hold)} had {num(h[g - 1], d)} after {'his first ' if g < len(h) else ''}{g}, so {sur} is " + (f"{num(abs(gap), d)} {u} {'ahead' if gap > 0 else 'behind'}." if abs(gap) >= (.5 if d else 1) else "dead level.")
                     + (f" What he still has to match: {surname(hold)} finished with {num(sum(wk['g'][g:]), d)} over his last {gms(len(h) - g)}." if len(h) - g in (1, 2, 3, 4) else "")},
               {"chart": {"type": "line", "title": f"{x['label'].capitalize()}, game by game", "y": u, "plain": True, "d": d, "xn": 1,
                          "series": [{"name": sur, "color": (D["teams"].get(who.get("tid")) or {}).get("c") or "2b7de9", "pts": [[k + 1, v] for k, v in enumerate(a)]}, {"name": f"{surname(hold)} '{str(target[2])[2:]}", "color": "8a94a6", "pts": [[k + 1, v] for k, v in enumerate(h)]}]}},
               {"learn": {"t": "How to read this chart", "fold": True, "p": [f"Each line adds up one player's {u}, game by game. Left is the first game he played that season, right is the latest. The higher line has more; where the two are level, they had the same total after the same number of games."]}}]
        if x["s"] in ("cy", "rec") and wk.get("tgt"):
            w = R.nfl_games(y); w = w[w.season_type == "REG"]; me = w[w.player_id == i]; tg = float(me.targets.sum()); att = float(w[w.team == me.team.iloc[-1]].attempts.sum()); f = full / x["tg"]; ypt, hpt = r.cy / max(1, tg), wk["yds"] / max(1, wk["tgt"])
            if tg:
                bl += [{"h": "The chances he gets" if ypt < hpt else "Doing it with less"},
                       {"p": f"{surname(hold)} was thrown {wk['tgt']} passes in {when}, by a team that threw {num(wk['att'])} times. {sur} has seen {num(tg)}, a pace of {num(tg * f)}, and his team is on pace for {num(att * f)} throws. He gains **{ypt:.1f}** yards every time the ball goes his way; {surname(hold)} gained {hpt:.1f}."}]
    note = next((z["t"] for z in Q.REF.get("notes") or [] if (z["sp"], z["y"], R.key(z["n"]), z["s"]) == (sp, y, R.key(n), x["s"])), None)
    if note: bl.append({"p": note})
    if len(L) > 1:
        o = L[1:4]; bl += [{"h": "It isn't the only chase"}, {"p": "He is also " + listed([(f"on pace for {num(z['pace'], z['d'])} {z['unit']}" if not z["avg"] else f"averaging {num(z['now'], 1)} {z['unit']}") + f" ({poss(z['best'][0][1])} {num(z['best'][0][0], 1 if z['avg'] else z['d'])} in {yr(sp, z['best'][0][2])} is the most {'since at least ' + yr(sp, z['since']) if not z['rec'] or z['rec'][0] != z['best'][0][0] else 'ever'})" for z in o]) + "."}]
    if sp == "nfl": bl += triple(y, t, i, n, sur)
    bl += race_part(sp, X, n, sur)
    bl.append({"learn": {"t": "How BFS works out the chance", "fold": True, "p": [f"BFS looked at every past player in its files who was among the league's top five in {x['label'] if x['s'] != 'dpts' else 'points by a defenseman'} halfway and three quarters of the way through a season, and at how he finished. On average they kept {Q.REF[sp][x['s']]['fit'][0] * 100:.0f}% of their pace. The chance comes from that, the games he has left and how much a player's games bounce around. Checked on those same seasons, the chances were honest: things given about a 30% chance happened about 30% of the time."]}})
    tid = who.get("tid"); e = who.get("eid") or who.get("id")
    return story(f"chase-{sp}-{i}-{y}" + ("-done-" + x["s"] if x["done"] else f"-{NOW.isocalendar()[0]}w{NOW.isocalendar()[1] // (1 if sp == 'nfl' else 2)}"), sp, "chase", title, dek, bl, score=x["sc"], **({"team": tid} if tid else {}),
                 **({"player": {"id": e, "n": n, "hs": f"https://a.espncdn.com/i/headshots/{HEAD[sp]}/players/full/{e}.png"}} if e and str(e).isdigit() else {}))


def target_all(x):
    v, n, y, _ = x["rec"]; return f"{n} set it at {num(v, 1 if x['avg'] else x['d'])} {'back in ' if y < 2000 else 'in '}{y if x['since'] == 1999 or y > 2100 else y}"


def triple(y, t, i, n, sur):
    """catches, yards and touchdowns all at once"""
    P = t[t.pos.isin(["WR", "TE", "RB"])]; r = t.loc[i]
    if not all(r[c] >= P[c].max() - .01 for c, _ in TRIPLE): return []
    second = {c: P.drop(i).nlargest(1, c).iloc[0] for c, _ in TRIPLE}; done = []
    for x in range(1999, y):
        p = past("nfl", x)
        if p is None: continue
        q = p[p.pos.isin(["WR", "TE", "RB"])]; w = q[(q.rec >= q.rec.max()) & (q.cy >= q.cy.max()) & (q.ctd >= q.ctd.max())]
        if len(w): done.append(f"{w.n.iloc[0]} ({x})")
    alone = [k for c, k in TRIPLE if r[c] - second[c][c] < .5]
    return [{"h": "The triple crown is in play too"},
            {"p": f"{sur} leads the league in catches, receiving yards and touchdown catches{' (tied for the lead in ' + listed(alone) + ')' if alone else ''}. Finish the season that way and it's the receiving triple crown. " + (f"Since 1999 only {listed(done)} {'have' if len(done) > 1 else 'has'} done it." if done else "Nobody has done it since at least 1999.")},
            {"table": {"cols": ["", sur, "Next best", ""], "tcol": 9, "rows": [[k.capitalize(), num(r[c]), num(second[c][c]), second[c].n] for c, k in TRIPLE]}}]


def positions(sp, k, y0=1999):
    """who has won an NFL award, by position"""
    out = {}
    for x in range(y0, season(sp)):
        w = R._raw(sp, k, x); p = past(sp, x)
        if not w or p is None: continue
        m = p[p.n.map(R.key) == R.key(w[0])]
        if len(m): out.setdefault(m.sort_values("gp").pos.iloc[-1], []).append(x)
    return out


def race_part(sp, X, n, sur):
    """where he stands with BFS's Best Season list and with the voters"""
    aw = {a["k"]: a for a in (X or {}).get("awards") or [] if not a.get("final")}; B = aw.get("best"); M = aw.get({"nhl": "hart", "ncaam": "poy"}.get(sp, "mvp")); f = lambda a: next(((k, r) for k, r in enumerate(a["rows"]) if R.key(r["n"]) == R.key(n)), None) if a else None
    b, m = f(B), f(M)
    if not b: return []
    k, r = b; at = "" if sp in ("nba", "wnba") else " at his position"; s = f"On BFS's Best Season list, which ignores votes and measures every player against the best past seasons{at}, {sur} is **No. {k + 1}** in the league, and it's the No. {r['place']} {r['grp']} season since {r['since']}." if r["place"] <= 100 else ""
    if not s: return []
    if M: s += f" The {M['n'].replace(' race', '')} is another matter: " + (f"BFS gives him {m[1]['dv']} there, with {M['rows'][0]['n']} the favorite at {M['rows'][0]['dv']}." if m and m[0] else f"he is the favorite there too, at {m[1]['dv']}." if m else f"BFS's favorite is {M['rows'][0]['n']} at {M['rows'][0]['dv']}.") if M["rows"][0].get("p") is not None else ""
    return [{"h": "How good is this season?"}, {"p": s.replace("another matter: he is the favorite there too", "his to lose as well: he is the favorite")}]


def write_case(sp, y, X, D, story, NOW):
    """the best season against the likely winner"""
    aw = {a["k"]: a for a in (X or {}).get("awards") or [] if not a.get("final")}; B, M = aw.get("best"), aw.get("hart" if sp == "nhl" else "mvp")
    if not B or not M or B["fr"] < .5 or M["rows"][0].get("p") is None: return None
    b, f = B["rows"][0], M["rows"][0]; n, sur = b["n"], surname(b["n"]); aname = M["n"].replace(" race", "")
    if R.key(n) == R.key(f["n"]) or b["place"] > 15: return None
    his = next((r for r in M["rows"] if R.key(r["n"]) == R.key(n)), None); fav = next((r for r in B["rows"] if R.key(r["n"]) == R.key(f["n"])), None); two = B["rows"][1]; lead = b["s"] - two["s"]
    bl = [{"p": f"Take the votes, the team records and the storylines away and ask one question: who is having the best season? BFS's answer is **{n}** ({b['tm']}). {b['line'].split(' · ')[0]}. Measured against every {b['grp']} season since {b['since']}, it ranks **No. {b['place']}**."},
          {"p": f"The {aname} is still **{poss(f['n'])}** to lose. BFS gives him {f['dv']}, learned from what voters have actually done, and " + (f"{sur} {his['dv']}." if his else f"{sur} doesn't make the top ten.")}]
    cl = [r for r in (b, *[z for z in M["rows"][:4] if R.key(z["n"]) != R.key(n)])]; g = {R.key(r["n"]): r for r in B["rows"]}; v = {R.key(r["n"]): r for r in M["rows"]}
    bl += [{"h": "Side by side"}, {"table": {"cols": ["Player", "This season", "Best Season grade", f"{aname} chance"], "tcol": 9, "rows": [[f"{r['n']} ({r['tm']})", r["line"], (g.get(R.key(r["n"])) or {}).get("dv", "outside the top 10"), (v.get(R.key(r["n"])) or {}).get("dv", "<1%")] for r in cl]}}]
    if sp == "nfl":
        P = positions("nfl", "mvp"); tot = sum(map(len, P.values())); pos = {"wide receiver": "WR", "tight end": "TE", "running back": "RB", "quarterback": "QB"}[b["grp"]]; q = len(P.get("QB", [])); mine = P.get(pos, [])
        if pos != "QB" and tot: bl += [{"h": "What he is up against"}, {"p": f"Of the {tot} MVPs from 1999 to {y - 1} in BFS's files, {q} were quarterbacks. " + (f"A {b['grp']} has won it {word(len(mine))} time{'' if len(mine) == 1 else 's'}, the last in {max(mine)}." if mine else f"Not one was a {b['grp']}.") + " A model that learns from votes can't see past that, which is why BFS keeps the two lists apart."}]
        T_ = (D["teams"].get(b.get("tid")) or {}).get("s"); c = f"The {T_} are {b['line'].split('team ')[-1]}" if T_ else ""; w = f["line"].split("team ")[-1]
        if c and w: bl.append({"p": f"Then there is winning, the number voters weigh most. {c}; {poss(f['n'])} team is {w}."})
    if lead > .4: bl.append({"h": "How big is the gap?"}); bl.append({"p": f"{sur} grades at {b['dv']}, and the next best season, {poss(two['n'])}, at {two['dv']}. On this scale 0 is an ordinary top season at a player's position and +3 is one of the best on record." + (f" {f['n']} is at {fav['dv']}." if fav and fav is not two else "")})
    bl.append({"p": f"So the honest version is two sentences. If the {aname} goes the way it usually goes, it's {f['n']}. If it goes to the best season, it's {n}."})
    bl.append({"learn": {"t": "How the two lists work", "fold": True, "p": [M["how"], B["how"]]}})
    e = b.get("eid") or b.get("id"); title = pick(f"{sp}{n}{NOW.isocalendar()[1]}t", f"The best season in {LG[sp]} belongs to {n}. The {aname} probably won't", f"The case for {n} as {aname}" if "Trophy" not in aname else f"The {aname} case for {n}")
    return story(f"case-{sp}-{y}-{NOW.isocalendar()[0]}w{NOW.isocalendar()[1] // 2}", sp, "case", title, f"BFS's Best Season list and its {aname} odds disagree. Here is why.", bl, score=2, **({"team": b["tid"]} if b.get("tid") else {}),
                 **({"player": {"id": e, "n": n, "hs": f"https://a.espncdn.com/i/headshots/{HEAD[sp]}/players/full/{e}.png"}} if e and str(e).isdigit() else {}))


def chase_stories(load, story, NOW, old):
    """each league's best two chases a week (every two weeks outside the NFL), a fallen record at once, and an award case every two weeks"""
    out = []; LD = (load("leaders") or {}).get("sports") or {}
    for sp in Q.STAT:
        D = load(sp)
        if not D or D.get("state") != "in": continue
        try:
            y, t = table(sp); full = Q.GAMES[sp]
            if t is None or t.tg.max() < .3 * full or t.tg.min() >= full: continue
            F = found(sp, t, full); L = sorted(F.items(), key=lambda kv: -kv[1][0]["sc"])
            for i, x in [z for z in L if z[1][0]["done"]] + [z for z in L if not z[1][0]["done"]][:2]: out.append(write_chase(sp, y, t, i, x, D, LD.get(sp), story, NOW, full))
            s = write_case(sp, y, LD.get(sp), D, story, NOW)
            if s: out.append(s)
        except Exception:
            import traceback; traceback.print_exc()
    return out
