"""BFS deep dives for the NFL, built on nflverse play-by-play (every snap of the season, with expected points added).

  EPA (expected points added): how much a play changed the offense's expected points, given down, distance and field position.
                   A 5-yard gain on 3rd-and-10 is negative; the same gain on 3rd-and-2 is positive. EPA per play is the best
                   single measure of how well an offense (or defense) is playing.
  success rate:    the share of plays with positive EPA (staying on schedule).
  pass / rush:     dropbacks (passes, sacks and scrambles) and designed runs.
  explosive plays: passes of 20+ yards and runs of 10+.
  sack rate:       sacks per dropback.     early-down pass rate over expected: on 1st and 2nd down with the game in the
                   balance (win probability 20-80%, first three quarters), how much more (or less) often a team passes than an
                   average team would in the same situations (nflverse's expected pass model). Passing more on early downs is
                   what the numbers have favored for years, so it is one of the clearest coaching fingerprints.
  fourth downs:    how often a team goes for it on 4th-and-2 or shorter at the 40 or closer to the end zone (where going for it
                   is almost always the better choice by expected points); another coaching fingerprint.
  fumble luck:     the share of all fumbles in a team's games (both sides) that it recovered. Recovering fumbles is close to a
                   coin flip, so a team far from 50% has been lucky or unlucky.
  third-down gap:  third-down conversion rate against early-down success rate. Third-down performance is much less stable
                   than early-down performance, so a big gap tends to close.
"""
import math, os, datetime
import numpy as np, pandas as pd
from .stories_deep import (n1, sg, pc, ordn, rec, plural, cap, nice_date, table, pick, poss_, surname, next_games)

NFL_AB = {}   # data/nfl.json uses nflverse abbreviations (LA, WAS), so none are needed


def load(season, S):
    f = os.path.join(S.CACHE, f"nflv_pbp_{season}.parquet")
    if not S.OFFLINE:
        try:
            b = S.get(f"https://github.com/nflverse/nflverse-data/releases/download/pbp/play_by_play_{season}.parquet", timeout=240)
            open(f + ".part", "wb").write(b); os.replace(f + ".part", f)
        except Exception as e: S.STATS["fail"].append(f"nflverse pbp {season}: {e}")
    if not os.path.exists(f): return None
    P = pd.read_parquet(f)
    P = P[P.season_type == "REG"].copy()
    for c in ("posteam", "defteam", "penalty_team", "home_team", "away_team"):
        P[c] = P[c].map(lambda x: NFL_AB.get(x, x) if isinstance(x, str) else x)
    return P


def names(S, season):
    f = os.path.join(S.CACHE, f"nflv_stats_player_week_{season}.parquet")
    if not os.path.exists(f): return {}
    W = pd.read_parquet(f)
    return dict(zip(W.player_id.astype(str), W.player_display_name.astype(str)))



def drive_stats(P, side_col):
    """per team (as offense when side_col is posteam, as defense when defteam): drives, points per drive, touchdown, field goal,
    punt and turnover rates, three-and-outs"""
    d = P[P.posteam.notna() & P.drive.notna() & P.fixed_drive_result.notna()].groupby(["game_id", "posteam", "drive"]).agg(
        res=("fixed_drive_result", "first"), plays=("play_type", lambda x: int(x.isin(["pass", "run"]).sum())), defteam=("defteam", "first")).reset_index()
    d["pts"] = d.res.map({"Touchdown": 7, "Field goal": 3, "Opp touchdown": -7, "Safety": -2}).fillna(0)
    d["tno"] = (d.res == "Punt") & (d.plays <= 3); d["to"] = d.res.isin(["Turnover", "Opp touchdown"])
    g = d.groupby(side_col).agg(n=("pts", "size"), ppd=("pts", "mean"), td=("res", lambda r: (r == "Touchdown").mean()), fg=("res", lambda r: (r == "Field goal").mean()),
                                punt=("res", lambda r: (r == "Punt").mean()), tno=("tno", "mean"), to=("to", "mean"))
    return g, g.mean(numeric_only=True)


def team_tables(P):
    """per-team offense and defense numbers, league-wide"""
    pl = P[P.play_type.isin(["pass", "run"]) & P.epa.notna() & P.posteam.notna()].copy()
    pl["db"] = pl.qb_dropback.fillna(0) == 1
    pl["expl"] = ((pl.db) & (pl.yards_gained >= 20)) | ((~pl.db) & (pl.yards_gained >= 10))
    pl["stuff"] = (~pl.db) & (pl.yards_gained <= 0)
    def side(g):
        d = g[g.db]; r = g[~g.db]; td = g[g.down == 3]
        n3 = td.third_down_converted.fillna(0).sum() + td.third_down_failed.fillna(0).sum()
        early = g[g.down.isin([1, 2])]
        return pd.Series({"plays": len(g), "games": g.game_id.nunique(), "epa": g.epa.mean(), "succ": g.success.mean(), "pass_epa": d.epa.mean(), "rush_epa": r.epa.mean(),
                          "pass_n": len(d), "rush_n": len(r), "sack": d.sack.fillna(0).mean(), "int": d.interception.fillna(0).mean(), "expl": g.expl.mean(),
                          "stuff": r.stuff.mean() if len(r) else np.nan, "third": td.third_down_converted.fillna(0).sum() / n3 if n3 else np.nan,
                          "early_succ": early.success.mean(), "fl": g.fumble_lost.fillna(0).sum(), "ints": d.interception.fillna(0).sum(), "sacks": d.sack.fillna(0).sum(),
                          "yds_play": g.yards_gained.mean(), "epa_g": g.epa.sum() / g.game_id.nunique()})
    O = pl.groupby("posteam").apply(side, include_groups=False)
    Dd = pl.groupby("defteam").apply(side, include_groups=False)
    # red zone: drives that reached the 20, and how many ended in a touchdown
    rz = P[P.yardline_100.notna() & (P.yardline_100 <= 20) & P.posteam.notna()].groupby(["game_id", "posteam", "drive"]).fixed_drive_result.first().reset_index()
    rz["td"] = rz.fixed_drive_result.eq("Touchdown")
    O["rz"] = rz.groupby("posteam").td.mean(); O["rz_n"] = rz.groupby("posteam").td.size()
    rzd = rz.merge(P[["game_id", "posteam", "defteam"]].drop_duplicates(), on=["game_id", "posteam"])
    Dd["rz"] = rzd.groupby("defteam").td.mean()
    # early-down pass rate over expected, neutral situations
    neu = pl[pl.down.isin([1, 2]) & pl.wp.between(.2, .8) & (pl.qtr <= 3) & pl.pass_oe.notna()]
    O["proe"] = neu.groupby("posteam").pass_oe.mean()
    # fourth-and-short decisions in go territory
    f4 = P[(P.down == 4) & (P.ydstogo <= 2) & (P.yardline_100 <= 60) & P.posteam.notna() & P.play_type.isin(["pass", "run", "punt", "field_goal"])].copy()
    f4["go"] = f4.play_type.isin(["pass", "run"])
    O["go4"] = f4.groupby("posteam").go.mean(); O["go4_n"] = f4.groupby("posteam").go.size(); O["go4_k"] = f4.groupby("posteam").go.sum()
    # penalties (accepted, against the team)
    pen = P[(P.penalty == 1) & P.penalty_team.notna()]
    O["pen_g"] = pen.groupby("penalty_team").size() / O.games; O["pen_yds_g"] = pen.groupby("penalty_team").penalty_yards.sum() / O.games
    # fumble luck: all fumbles in the team's games, share it recovered
    fu = P[P.fumble.fillna(0) == 1]
    own = fu.groupby("posteam").agg(n=("fumble", "size"), lost=("fumble_lost", "sum")); opp = fu.groupby("defteam").agg(n=("fumble", "size"), lost=("fumble_lost", "sum"))
    O["fum_n"] = own.n.add(opp.n, fill_value=0); O["fum_rec"] = (own.n - own.lost).add(opp.lost, fill_value=0) / O.fum_n
    return O, Dd


def L_(O, Dd):
    return {k: float(O[k].mean()) for k in O.columns}, {k: float(Dd[k].mean()) for k in Dd.columns}


def rk(S_, t, k, high=True):
    v = S_[k].dropna(); x = S_.loc[t, k]
    return 1 + int((v > x).sum() if high else (v < x).sum()), len(v)


def qbs(P, t, nm, gids=None):
    d = P[(P.posteam == t) & (P.qb_dropback == 1) & P.epa.notna() & (P.game_id.isin(gids) if gids is not None else True)].copy()
    d["qb"] = d.passer_player_id.fillna(d.rusher_player_id)
    g = d.groupby("qb").agg(n=("epa", "size"), epa=("epa", "mean"), succ=("success", "mean"), cpoe=("cpoe", "mean"), sack=("sack", "mean"), int_=("interception", "mean"),
                            games=("game_id", "nunique"), name=("passer_player_name", "last")).reset_index()
    g["name"] = g.qb.map(lambda q: nm.get(str(q))).fillna(g.name)
    return g.sort_values("n", ascending=False).reset_index(drop=True)


def all_qbs(P, nm, min_n=150):
    d = P[(P.qb_dropback == 1) & P.epa.notna()].copy(); d["qb"] = d.passer_player_id.fillna(d.rusher_player_id)
    g = d.groupby("qb").agg(n=("epa", "size"), epa=("epa", "mean"), cpoe=("cpoe", "mean"), team=("posteam", "last")).reset_index()
    g["name"] = g.qb.map(lambda q: nm.get(str(q)))
    return g[g.n >= min_n].sort_values("epa", ascending=False).reset_index(drop=True)


def targets(P, t, nm, gids=None):
    d = P[(P.posteam == t) & (P.play_type == "pass") & P.receiver_player_id.notna() & (P.game_id.isin(gids) if gids is not None else True)]
    if not len(d): return pd.DataFrame()
    g = d.groupby("receiver_player_id").agg(tg=("epa", "size"), epa=("epa", "sum"), yds=("yards_gained", "sum"), name=("receiver_player_name", "last")).reset_index()
    g["share"] = g.tg / len(d); g["name"] = g.receiver_player_id.map(lambda q: nm.get(str(q))).fillna(g.name)
    return g.sort_values("tg", ascending=False).reset_index(drop=True)


def learn():
    return {"learn": {"t": "The numbers in this piece, explained", "fold": True, "p": [
        "**EPA (expected points added)** measures how much each play changed a team's expected points, given the down, distance and field position. A 5-yard gain on 3rd-and-10 is a bad play; "
        "the same gain on 3rd-and-2 is a good one. **EPA per play** is the best single number for how well an offense or defense is playing; for a defense, lower is better.",
        "**Success rate** is the share of plays with positive EPA: how often a team stays on schedule.",
        "**Dropbacks** are passes, sacks and quarterback scrambles. **CPOE** (completion percentage over expected) is how much more often a quarterback completes passes than an average passer would on the same throws.",
        "**Early-down pass rate over expected** compares how often a team passes on 1st and 2nd down, with the game still in the balance, against what an average team does in the same spots. "
        "The numbers have favored passing on early downs for years, so it's one of the clearest windows into a coaching staff.",
        "**Fourth-and-short decisions**: on 4th-and-2 or shorter at the opponent's 40 or closer (well, the 40 from your own end through the end zone), going for it is almost always worth more than kicking. How often a team goes is a coaching fingerprint.",
        "**Fumble luck**: recovering a loose ball is close to a coin flip, so teams that recover far more (or fewer) than half of all fumbles in their games have been lucky (or unlucky)."]}}


def oname(D, o): return "the " + D["teams"][o]["s"] if o in D["teams"] else o


def team_games(D, t):
    out = []
    for gid, tt, h, a, hs, as_, p, post, neu in D["games"]:
        if t not in (h, a) or hs is None: continue
        mine = h == t; ms, ts = (hs, as_) if mine else (as_, hs)
        out.append({"gid": gid, "opp": a if mine else h, "home": mine, "m": ms - ts, "ms": ms, "ts": ts})
    return out


def nxt(D, t):
    nx = next_games(D, t, 2)
    return ("Next up, with BFS's win chance: " + "; ".join(f"{'vs' if h else 'at'} {oname(D, o)} ({pc(p, 0)})" for o, h, p in nx) + ".") if nx else ""


# ------------------------------------------------------------------------------------------------ diagnosis
def diagnosis_story(D, P, O, Dd, LO, LD, t, nm, story, NOW, mode):
    m = D["teams"][t]; good = mode == "good"; full, short = m["n"], m["s"]
    Tf, Ts = f"The {full}", f"the {short}"
    o, d = O.loc[t], Dd.loc[t]; N = len(O)
    sid = f"deep-nfl-diag-{t}-{NOW.strftime('%Y%m%d')}"
    GG = team_games(D, t)
    bl = [{"p": f"{Tf} are {m['rec']}, scoring {n1(m['pf'])} points a game and allowing {n1(m['pa'])}, and they're {ordn(m['rk'])} in BFS Power."},
          {"p": pick(sid + "h", (f"An NFL season is only 17 games, so every week of losing feels like a crisis. Let's slow down and go snap by snap: is it the quarterback, the line, the defense, "
                                 "the play-calling or the bounces? The play-by-play has a pretty clear answer.") if not good else
                                (f"Seventeen games is a small sample, and plenty of teams look great in December and fold in January. Let's go snap by snap and find out what's real about {Ts}."),
                     "Here's the full breakdown, from EPA to fourth downs, with a verdict at the end.")},
          {"stats": [["Offense EPA/play", sg(o.epa, 3), f"{ordn(rk(O, t, 'epa')[0])} of {N}"], ["Defense EPA/play", sg(d.epa, 3), f"{ordn(rk(Dd, t, 'epa', False)[0])} of {N}"],
                     ["Success rate", pc(o.succ), f"offense, {ordn(rk(O, t, 'succ')[0])}"], ["Turnovers", str(int(o.ints + o.fl)), f"forced {int(d.ints + d.fl)}"]]}]
    # how they got here: every game, with the offense's and defense's EPA per play that day
    pl = P[P.play_type.isin(["pass", "run"]) & P.epa.notna()]
    rows = []
    for g in sorted(GG, key=lambda g: g["gid"]):
        gp = pl[pl.game_id == g["gid"]]
        if not len(gp): continue
        wk = int(gp.week.iloc[0])
        rows.append((wk, g, gp[gp.posteam == t].epa.mean(), gp[gp.defteam == t].epa.mean()))
    if rows:
        bl.append({"h": "How they got here"})
        bl.append({"chart": {"type": "bars", "title": f"{short}: margin in every game", "y": "points (won by +, lost by −)",
                             "bars": [{"x": f"Wk {wk}", "v": int(g["m"]), "tip": f"{'vs' if g['home'] else 'at'} {D['teams'].get(g['opp'], {}).get('s', g['opp'])} {int(g['ms'])}-{int(g['ts'])}"} for wk, g, a_, b_ in rows]}})
        bl.append(table(["Week", "Opponent", "Result", "Offense EPA/play", "Defense EPA/play"],
                        [[str(wk), ("vs " if g["home"] else "at ") + D["teams"].get(g["opp"], {}).get("s", g["opp"]), f"{'W' if g['m'] > 0 else 'L' if g['m'] < 0 else 'T'} {int(g['ms'])}-{int(g['ts'])}",
                          sg(a_, 2), sg(b_, 2)] for wk, g, a_, b_ in rows]))
        bestw = max(rows, key=lambda r: r[2] - r[3]); worstw = min(rows, key=lambda r: r[2] - r[3])
        bl.append({"p": f"Their best game by efficiency was week {bestw[0]} against {oname(D, bestw[1]['opp'])} ({sg(bestw[2], 2)} EPA per play on offense, {sg(bestw[3], 2)} allowed); their worst, week {worstw[0]} against "
                        f"{oname(D, worstw[1]['opp'])} ({sg(worstw[2], 2)} and {sg(worstw[3], 2)}). " + (f"Over the last four games the offense is at {sg(np.mean([r[2] for r in rows[-4:]]), 3)} per play and the defense at {sg(np.mean([r[3] for r in rows[-4:]]), 3)}." if len(rows) >= 6 else "")})
    # offense or defense
    bl.append({"h": "Offense or defense?"})
    oc = {"Passing offense": (o.pass_epa - LO["pass_epa"]) * o.pass_n / o.games, "Rushing offense": (o.rush_epa - LO["rush_epa"]) * o.rush_n / o.games,
          "Pass defense": -(d.pass_epa - LD["pass_epa"]) * d.pass_n / d.games, "Run defense": -(d.rush_epa - LD["rush_epa"]) * d.rush_n / d.games}
    bl.append({"chart": {"type": "cbar", "title": f"{short}: expected points a game above or below average, by unit", "d": 1, "rows": [{"k": k, "v": round(float(v), 1)} for k, v in oc.items()],
                         "note": "EPA per play against the league average, times plays a game. Positive helps the team. Turnovers and sacks are included in the passing numbers."}})
    srt = sorted(oc.items(), key=lambda r: r[1])
    off = oc["Passing offense"] + oc["Rushing offense"]; de = oc["Pass defense"] + oc["Run defense"]
    bl.append({"p": f"Add it up and {Ts} are {sg(off)} expected points a game on offense and {sg(de)} on defense, against an average team. "
                    + ((("It's both, which is why the record looks like this." if off < -2 and de < -2 else f"It's mostly the {'offense' if off < de else 'defense'}.")) if not good else
                       ("Both units are good, which is rare." if off > 2 and de > 2 else f"It's mostly the {'offense' if off > de else 'defense'}."))
                    + f" The biggest single piece: **{srt[0][0].lower() if not good else srt[-1][0].lower()}** ({sg(srt[0][1] if not good else srt[-1][1])} a game)."})
    bl.append({"p": f"On offense: {sg(o.pass_epa, 3)} EPA per dropback ({ordn(rk(O, t, 'pass_epa')[0])}) and {sg(o.rush_epa, 3)} per run ({ordn(rk(O, t, 'rush_epa')[0])}); "
                    f"{pc(o.expl)} of plays go for big gains ({ordn(rk(O, t, 'expl')[0])}); {pc(o.third)} on third down ({ordn(rk(O, t, 'third')[0])}); "
                    f"touchdowns on {pc(o.rz)} of red-zone trips ({ordn(rk(O, t, 'rz')[0])}). "
                    f"On defense: {sg(d.pass_epa, 3)} EPA per dropback allowed ({ordn(rk(Dd, t, 'pass_epa', False)[0])}) and {sg(d.rush_epa, 3)} per run ({ordn(rk(Dd, t, 'rush_epa', False)[0])}), "
                    f"{int(d.sacks)} sacks and {int(d.ints + d.fl)} takeaways."})
    # QB
    q = qbs(P, t, nm); A = all_qbs(P, nm)
    blame = []
    if len(q):
        bl.append({"h": "Is it the quarterback?" if not good else "How much is the quarterback?"})
        bl.append(table(["Quarterback", "Dropbacks", "EPA/dropback", "CPOE", "Sack rate", "INT rate"],
                        [[r.name, int(r.n), sg(r.epa, 3), sg(r.cpoe, 1) if not math.isnan(r.cpoe) else "-", pc(r.sack), pc(r.int_)] for r in q.head(3).itertuples() if r.n >= 20]))
        q0 = q.iloc[0]
        rq = (A.index[A.qb == q0.qb][0] + 1) if (A.qb == q0.qb).any() else None
        txt = f"{q0['name']} has taken {plural(int(q0.n), 'dropback')} at {sg(q0.epa, 3)} EPA each"
        txt += (f", {ordn(rq)} of {len(A)} quarterbacks with 150 or more." if rq else ".")
        if not math.isnan(q0.cpoe): txt += f" He's completing passes at {sg(q0.cpoe)} points over what an average passer would on the same throws. "
        if rq and rq > len(A) * .7: txt += "That's bottom-tier quarterback play, and in today's NFL there's no hiding it. "; blame.append(("qb", q0["name"], 3))
        elif rq and rq <= len(A) * .25: txt += "That's top-tier quarterback play, the most valuable thing a team can have. "
        if len(q) > 1 and q.iloc[1].n >= 60: txt += f"{q.iloc[1]['name']} has also played ({int(q.iloc[1].n)} dropbacks, {sg(q.iloc[1].epa, 3)} EPA each), so quarterback instability is part of this story."
        bl.append({"p": txt.strip()})
    # line + weapons
    bl.append({"h": "The line and the weapons"})
    tg = targets(P, t, nm)
    txt = (f"Up front, they've allowed a sack on {pc(o.sack)} of dropbacks ({ordn(rk(O, t, 'sack', False)[0])} of {N}) and {pc(o.stuff)} of runs are stopped at or behind the line ({ordn(rk(O, t, 'stuff', False)[0])}). "
           + ("Both are problems, and they point at the offensive line." if rk(O, t, 'sack', False)[0] > N * .7 and rk(O, t, 'stuff', False)[0] > N * .7 else
              "The pass protection is a problem; sacks are partly on the quarterback too (holding the ball), but this many is a line issue." if rk(O, t, 'sack', False)[0] > N * .75 else
              "The line is holding up its end." if rk(O, t, 'sack', False)[0] <= N / 2 and rk(O, t, 'stuff', False)[0] <= N / 2 else ""))
    if rk(O, t, 'sack', False)[0] > N * .75 and not good: blame.append(("line", None, 2))
    if len(tg):
        txt += " The main targets: " + "; ".join(f"{r.name} ({pc(r.share, 0)} of targets, {int(r.yds)} yards, {sg(r.epa / r.tg, 2)} EPA a target)" for r in tg.head(3).itertuples()) + "."
    bl.append({"p": txt})
    # coaching
    bl.append({"h": "Is it the coach?" if not good else "How much credit does the coach get?"})
    flags, fine = [], []
    pr = o.proe; r_pr = rk(O, t, "proe")[0]
    if not math.isnan(pr):
        if pr < -4: flags.append(f"they pass {n1(-pr)} percentage points less than expected on early downs in neutral situations ({ordn(r_pr)} of {N}), which the numbers have long said costs points")
        elif pr > 4: fine.append(f"they pass {n1(pr)} points more than expected on early downs in neutral situations ({ordn(r_pr)} of {N}), the aggressive approach the numbers favor")
    if o.go4_n >= 4:
        lg4 = O.go4_k.sum() / O.go4_n.sum()
        if o.go4 < lg4 - .2: flags.append(f"they went for it on just {int(o.go4_k)} of {int(o.go4_n)} fourth-and-shorts in go territory (league {pc(lg4, 0)})")
        elif o.go4 > lg4 + .15: fine.append(f"they went for it on {int(o.go4_k)} of {int(o.go4_n)} fourth-and-shorts in go territory (league {pc(lg4, 0)})")
    rp = rk(O, t, "pen_g", False)[0]
    if rp > N * .8: flags.append(f"they're {ordn(rp)} of {N} in penalties ({n1(o.pen_g)} a game, {n1(o.pen_yds_g)} yards)")
    elif rp <= N * .2: fine.append(f"they're one of the least penalized teams ({n1(o.pen_g)} a game)")
    one = [g for g in GG if abs(g["m"]) <= 8]; ow = sum(1 for g in one if g["m"] > 0)
    bl.append({"p": "Play-by-play can't show a game plan or a locker room. It can show the decisions a staff makes every week: how often it passes when it doesn't have to, whether it goes for it on fourth-and-short, "
                    "and how disciplined the team is. " + ("The red flags: " + "; ".join(flags) + ". " if flags else "") + (("In the staff's favor: " if flags else "On those, the evidence is good: ") + "; ".join(fine) + ". " if fine else "")
                    + (f"They're {rec(ow, len(one) - ow)} in one-score games." if one else "")})
    bl.append({"p": "Verdict on the staff: " + (("there's a real case; these are choices, not bad luck." if len(flags) >= 2 else "a partial case; one habit stands out, but it's not the main story." if flags else "not the main problem.") if not good else
                                                ("real credit: they make the choices the numbers favor." if len(fine) >= 2 else "solid; nothing holding the roster back."))})
    if len(flags) >= 2: blame.append(("coach", None, 1.5))
    # luck
    bl.append({"h": "Luck"})
    lk = m.get("luck") or 0
    txt = f"By point differential, a team like this would usually have about {round(m['w'] - lk)} wins; they have {m['w']}. "
    if not math.isnan(o.fum_rec) and o.fum_n >= 8:
        txt += f"They've recovered {pc(o.fum_rec, 0)} of the {int(o.fum_n)} fumbles in their games. " + ("That's well above the coin-flip 50%, a bounce that won't last." if o.fum_rec > .6 else "That's well below 50%, the kind of bad luck that evens out." if o.fum_rec < .4 else "")
    gap = o.third - LO["third"] - (o.early_succ - LO["early_succ"]) * 1.5
    if abs(gap) > .05: txt += f" Their third-down rate ({pc(o.third)}) is {'better' if gap > 0 else 'worse'} than their early-down play would predict; third downs are notoriously streaky, so expect that to move."
    bl.append({"p": txt.strip()})
    if not good:
        bl.append({"h": "What's working"})
        ok = []
        if srt[-1][1] > .5: ok.append(f"their {srt[-1][0].lower()} is above average ({sg(srt[-1][1])} a game)")
        if len(tg) and tg.iloc[0].epa / tg.iloc[0].tg > .15: ok.append(f"{tg.iloc[0]['name']} has been productive ({sg(tg.iloc[0].epa / tg.iloc[0].tg, 2)} EPA a target)")
        if d.sacks >= Dd.sacks.quantile(.7): ok.append(f"the pass rush has {int(d.sacks)} sacks")
        if lk <= -1: ok.append("they've been unlucky in close games, and that tends to turn")
        bl.append({"p": ("Not everything is broken: " + "; ".join(ok) + "." if ok else "Honestly, not much. This is a rebuild, not a tune-up.")})
        bl.append({"h": "What would change things"})
        fx_ = [f"fix the {srt[0][0].lower()}, the biggest leak at {sg(srt[0][1])} expected points a game"]
        if any(b_[0] == "qb" for b_ in blame): fx_.append("find a quarterback; nothing else on this list matters as much in the long run")
        if any(b_[0] == "line" for b_ in blame): fx_.append("protect the passer: a sack rate this high wrecks drives no matter who's throwing")
        if not math.isnan(pr) and pr < -4: fx_.append("pass more on early downs, the cheapest fix there is")
        if o.go4_n >= 4 and o.go4 < O.go4_k.sum() / O.go4_n.sum() - .2: fx_.append("go for it on fourth-and-short")
        if rp > N * .8: fx_.append("clean up the penalties")
        bl.append({"p": "In order of impact: " + "; ".join(f"**{i + 1}.** {x}" for i, x in enumerate(fx_[:4])) + "."})
    # verdict
    bl.append({"h": "The verdict" if not good else "So, how real is it?"})
    if not good:
        parts = [(k.lower(), -v, f"{sg(v)} expected points a game") for k, v in srt if v < -1]
        for kd, who, w in blame:
            if kd == "qb": parts.append((f"{who}'s play", w, "bottom-tier EPA per dropback"))
            if kd == "line": parts.append(("the offensive line", w, f"{pc(o.sack)} sack rate"))
            if kd == "coach": parts.append(("the play-calling and decisions", w, "early downs, fourth downs, penalties"))
        if lk <= -1: parts.append(("close-game luck", -lk, f"about {round(-lk)} wins below their margin"))
        parts.sort(key=lambda r: -r[1]); seen = set(); parts = [p for p in parts if not (p[0] in seen or seen.add(p[0]))]
        bl.append({"p": "If I had to split the blame, in order: " + "; ".join(f"**{cap(p[0])}** ({p[2]})" for p in parts[:4]) + "." if parts else "No single culprit stands out; it's a lot of small things."})
    else:
        risks = []
        if lk >= 1: risks.append(f"they've won about {round(lk)} more games than their margin suggests")
        if not math.isnan(o.fum_rec) and o.fum_rec > .6 and o.fum_n >= 8: risks.append(f"they've recovered {pc(o.fum_rec, 0)} of fumbles")
        if srt[0][1] < -1: risks.append(f"their {srt[0][0].lower()} is a weakness ({sg(srt[0][1])} a game)")
        bl.append({"p": ("What could derail it: " + "; ".join(risks) + "." if risks else "There's no obvious soft spot: the efficiency backs up the record.")})
    nl = nxt(D, t)
    if nl: bl.append({"p": nl})
    bl.append(learn())
    title = (pick(sid + "t", f"What's actually wrong with {Ts}? A snap-by-snap diagnosis", f"Why {Ts} are {m['rec']}: quarterback, line, defense, coaching or luck?") if not good else
             pick(sid + "t", f"How {Ts} got this good, and whether it lasts", f"Inside {Ts} at {m['rec']}: what's real and what isn't"))
    dek = ("EPA by unit, the quarterback, the line and the weapons, the coaching decisions, luck, and a verdict on who's to blame." if not good else
           "EPA by unit, the quarterback, the coaching decisions, and the risks.")
    return story(sid, "nfl", "deep", title, dek, bl, team=t, sub="diagnosis")


# ------------------------------------------------------------------------------------------------ hidden
def hidden_story(D, P, O, Dd, LO, LD, nm, story, NOW, used, skip=()):
    c = []
    def z(Sx, k, kind, w=1.0, min_col=None, min_v=0):
        v = Sx[k].dropna()
        if min_col: v = v[Sx.loc[v.index, min_col] >= min_v]
        mu, sd = v.mean(), v.std()
        for t, x in v.items():
            if t in skip or t not in D["teams"]: continue
            c.append((abs(x - mu) / sd * w if sd else 0, kind, t, float(x), float(mu), float(sd), x > mu))
    z(O, "fum_rec", "fumble", 1.0, "fum_n", 10); z(O, "go4", "fourth", 1.0, "go4_n", 5); z(O, "proe", "proe", .9); z(O, "rz", "redzone", .9); z(O, "pen_g", "penalty", .8)
    gap = (O.third - LO["third"]) - (O.early_succ - LO["early_succ"]) * 1.5
    O = O.assign(gap3=gap); z(O, "gap3", "third", 1.0)
    z(Dd, "expl", "explosive_d", .9)
    kinds_recent = {u[:-2] for u in used if u.endswith("-k")}
    c = [x for x in c if f"{x[1]}-{x[2]}" not in used and x[1] not in kinds_recent]
    if not c: return None
    zz, kind, t, x, mu, sd, hi = max(c, key=lambda r: r[0])
    if zz < 1.8: return None
    m = D["teams"][t]; full, short = m["n"], m["s"]; Tf, Ts = f"The {full}", f"the {short}"; o, d = O.loc[t], Dd.loc[t]; N = len(O)
    sid = f"deep-nfl-hidden-{kind}-{t}-{NOW.strftime('%Y%m%d')}"
    bl = []
    lk = m.get("luck") or 0
    if kind == "fumble":
        bl.append({"p": f"There have been {int(o.fum_n)} fumbles in {poss_(Ts)} games this season, theirs and their opponents'. They've recovered {pc(x, 0)} of them. The league average is {pc(mu, 0)}."})
        bl.append({"p": "Here's why that matters: who recovers a loose ball is close to a coin flip. Teams don't have a repeatable skill for it, and year to year, fumble recovery rates bounce around 50% at random. "
                        "Forcing fumbles is a skill; falling on them mostly isn't. So a team far from 50% has either been gifted possessions or robbed of them."})
        swing = (x - .5) * o.fum_n
        bl.append({"stats": [["Fumbles in their games", str(int(o.fum_n)), ""], ["Recovered", pc(x, 0), f"league {pc(mu, 0)}"], ["Extra possessions", sg(swing, 0), "vs a coin flip"]]})
        bl.append({"h": "What it's worth"})
        bl.append({"p": f"Compared with a coin flip, that's about {abs(round(swing))} possessions {'gained' if swing > 0 else 'lost'}. A turnover is worth roughly four to five points in expected points, so that's on the order of "
                        f"{round(abs(swing) * 4.5)} points over the season, about {n1(abs(swing) * 4.5 / max(o.games, 1))} a game. In a league where a third of games are decided by a field goal or less, that's real."})
        bl.append({"p": f"For the full picture: {Ts} are {m['rec']} with a point differential of {sg(m['mov'])} a game. "
                        + (f"Their record is about {round(abs(lk))} wins {'better' if lk > 0 else 'worse'} than their margin suggests, and the loose balls are part of why." if abs(lk) >= 1 else "")})
    elif kind == "fourth":
        lg4 = O.go4_k.sum() / O.go4_n.sum()
        bl.append({"p": f"On fourth-and-2 or shorter at the 40 or closer, {Ts} have gone for it {int(o.go4_k)} times out of {int(o.go4_n)}: {pc(x, 0)}. The league as a whole goes {pc(lg4, 0)} of the time."})
        bl.append({"p": "This is the decision analytics settled years ago. In that part of the field, a team converts fourth-and-short a little better than half the time, and the points gained from keeping the drive alive "
                        "outweigh the points from a field goal or the field position from a punt. Teams have gotten much more aggressive, but there's still a wide range, and it comes down to one person: the head coach."})
        f4 = P[(P.posteam == t) & (P.down == 4) & (P.ydstogo <= 2) & (P.yardline_100 <= 60) & P.play_type.isin(["pass", "run"])]
        conv = f4.fourth_down_converted.fillna(0).sum()
        bl.append({"stats": [["Went for it", f"{int(o.go4_k)} of {int(o.go4_n)}", f"league {pc(lg4, 0)}"], ["Converted", f"{int(conv)} of {len(f4)}", ""], ["Their rank", f"{ordn(rk(O, t, 'go4')[0])} of {N}", "in aggressiveness"]]})
        kicks = P[(P.posteam == t) & (P.down == 4) & (P.ydstogo <= 2) & (P.yardline_100 <= 60) & P.play_type.isin(["punt", "field_goal"])]
        if len(kicks):
            bl.append({"p": f"The times they didn't go: {plural(int((kicks.play_type == 'punt').sum()), 'punt')} and {plural(int((kicks.play_type == 'field_goal').sum()), 'field goal attempt')} on fourth-and-short in that part of the field"
                            + (f", including a punt from the opponent's {int(kicks[kicks.play_type == 'punt'].yardline_100.min())}." if (kicks.play_type == 'punt').any() and kicks[kicks.play_type == 'punt'].yardline_100.min() <= 45 else ".")})
        bl.append({"p": ("Being this aggressive is worth something like half a win to a win over a season by most estimates, and it also shapes the whole offense: a team that knows it has four downs can call plays differently on third." if hi else
                         "Being this conservative costs real points over a season, by most estimates somewhere around half a win to a win. It's one of the few choices that's entirely in the staff's hands.")})
    elif kind == "proe":
        rr = rk(O, t, 'proe')[0] if hi else N + 1 - rk(O, t, 'proe')[0]
        bl.append({"p": f"On first and second down, with the game still in the balance, {Ts} pass {n1(abs(x))} percentage points {'more' if x > 0 else 'less'} often than an average team would in the same situations. "
                        f"That's {('the most' if hi else 'the least') if rr == 1 else ordn(rr) + ('-most' if hi else '-least')} pass-heavy approach in the league."})
        bl.append({"p": "This is the play-calling fingerprint analysts watch most. For years the numbers have shown that passing on early downs produces more expected points than running, on average, across the league. "
                        "Teams that 'establish the run' on first down tend to put themselves in third-and-long. That doesn't mean every team should pass every down; it means the default should lean pass."})
        bl.append({"stats": [["Pass EPA", sg(o.pass_epa, 3), f"{ordn(rk(O, t, 'pass_epa')[0])} of {N}"], ["Rush EPA", sg(o.rush_epa, 3), f"{ordn(rk(O, t, 'rush_epa')[0])} of {N}"], ["Early-down success", pc(o.early_succ), ""]]})
        bl.append({"p": (f"Is it working? Their passes produce {sg(o.pass_epa, 3)} EPA per dropback and their runs {sg(o.rush_epa, 3)} per carry. " +
                         ("The passing game is clearly the better option, so leaning on it is the right call." if o.pass_epa > o.rush_epa + .05 and hi else
                          "The passing game is clearly the better option, which makes running this much on early downs hard to justify." if o.pass_epa > o.rush_epa + .05 else
                          "Their running game is unusually efficient, which is the one situation where leaning on it makes sense." if o.rush_epa > o.pass_epa else
                          "The two are close, so the choice matters less for them than for most teams."))})
        nd = P[(P.posteam == t) & P.down.isin([1, 2]) & P.wp.between(.2, .8) & (P.qtr <= 3) & P.play_type.isin(["pass", "run"]) & P.epa.notna()]
        if len(nd):
            pe = nd[nd.qb_dropback == 1].epa.mean(); re_ = nd[nd.qb_dropback != 1].epa.mean()
            bl.append({"p": f"In exactly those situations (early downs, game in the balance), their dropbacks have averaged {sg(pe, 3)} EPA and their runs {sg(re_, 3)}. "
                            f"Each early-down play moved from a run to a pass has been worth about {sg(pe - re_, 3)} expected points for this offense."})
    elif kind == "redzone":
        bl.append({"p": f"{Tf} score touchdowns on {pc(x)} of their trips inside the 20. The league average is {pc(mu)}. Over {int(o.rz_n)} red-zone trips, that's "
                        f"about {abs(round((x - mu) * o.rz_n))} touchdowns {'more' if hi else 'fewer'} than an average team would have."})
        bl.append({"p": "Every red-zone trip that ends in a field goal instead of a touchdown costs four points. Red-zone efficiency is the difference between a good offense and a scoring offense, but it's also "
                        "streakier than people think: the sample is small, and it tends to move toward how well a team moves the ball everywhere else."})
        bl.append({"p": f"Everywhere else, their offense is at {sg(o.epa, 3)} EPA per play ({ordn(rk(O, t, 'epa')[0])} of {N}). "
                        + ("So the red zone is running ahead of the rest of the offense, which usually means it cools off." if hi and rk(O, t, 'epa')[0] > N / 3 else
                           "So the red zone is lagging behind the rest of the offense, which usually means it improves." if not hi and rk(O, t, 'epa')[0] < 2 * N / 3 else
                           "The red zone matches the rest of the offense, so this is probably who they are.")})
        bl.append({"p": f"In points: about {abs(round((x - mu) * o.rz_n * 4))} over the season, roughly {n1(abs((x - mu) * o.rz_n * 4) / o.games)} a game."})
    elif kind == "penalty":
        bl.append({"p": f"{Tf} are flagged {n1(x)} times a game for {n1(o.pen_yds_g)} yards, {'the most' if hi and rk(O, t, 'pen_g')[0] == 1 else 'the fewest' if not hi and rk(O, t, 'pen_g', False)[0] == 1 else 'among the most' if hi else 'among the fewest'} in the league (average {n1(mu)})."})
        bl.append({"p": "Penalties are the most direct measure of discipline, and they're expensive: a holding call wipes out a gain and puts the offense behind schedule; a defensive pass interference can be a 40-yard gift. "
                        "Some penalties come with an aggressive style (a pass rush that jumps the snap, corners who play tight), but year over year, the most-penalized teams tend to be the less disciplined ones."})
        pen = P[(P.penalty == 1) & (P.penalty_team == t)]
        if "penalty_type" in P.columns and len(pen):
            top = pen.penalty_type.value_counts().head(3)
            bl.append({"p": "The most common flags: " + "; ".join(f"{k.lower()} ({v})" for k, v in top.items()) + "."})
    elif kind == "third":
        bl.append({"p": f"{Tf} convert {pc(o.third)} of their third downs ({ordn(rk(O, t, 'third')[0])} of {N}). On first and second down, their success rate is {pc(o.early_succ)} ({ordn(rk(O, t, 'early_succ')[0])}). "
                        f"Those two numbers usually travel together, and for {Ts} they don't."})
        bl.append({"p": "Analysts noticed years ago that third-down performance is much less stable than early-down performance. An offense that's good on first and second down tends to stay good; an offense that's living "
                        "on third-down conversions tends to come back to earth, and vice versa. So when the two disagree, the early downs are the better guide."})
        bl.append({"p": ("Their third-down rate is running ahead of their early downs, which means some of their success is likely to fade." if hi else
                         "Their third-down rate is lagging behind their early downs, which means better days are likely ahead on the money down.")})
    elif kind == "explosive_d":
        bl.append({"p": f"{pc(x)} of the plays run against {poss_(Ts)} defense go for big gains (passes of 20+ yards, runs of 10+). The league average is {pc(mu)}."})
        bl.append({"p": "Explosive plays are where games swing. A defense can win most snaps and still lose the game if it gives up three or four chunk plays; a defense that never gives up the big one forces offenses "
                        "to string together long drives, and long drives stall."})
        bl.append({"p": f"Overall they allow {sg(d.epa, 3)} EPA per play ({ordn(rk(Dd, t, 'epa', False)[0])} of {N}); {sg(d.pass_epa, 3)} per dropback and {sg(d.rush_epa, 3)} per run."})
    # the rest of the picture, whether it matters, what to watch
    q = qbs(P, t, nm)
    bl.append({"p": f"For the full picture: {Ts} are {m['rec']} and {ordn(m['rk'])} in BFS Power. Their offense is at {sg(o.epa, 3)} EPA per play ({ordn(rk(O, t, 'epa')[0])} of {N}) and their defense allows "
                    f"{sg(d.epa, 3)} ({ordn(rk(Dd, t, 'epa', False)[0])})" + (f"; {q.iloc[0]['name']} has taken most of the snaps at quarterback ({sg(q.iloc[0].epa, 3)} EPA per dropback)." if len(q) else ".")})
    keyc = {"fumble": (O, "fum_rec"), "fourth": (O, "go4"), "proe": (O, "proe"), "redzone": (O, "rz"), "penalty": (O, "pen_g"), "third": (O, "gap3"), "explosive_d": (Dd, "expl")}[kind]
    marg = pd.Series({k: D["teams"][k]["mov"] for k in O.index if k in D["teams"]})
    vv = keyc[0][keyc[1]].reindex(marg.index).dropna()
    if len(vv) > 10:
        cr = float(np.corrcoef(vv, marg.reindex(vv.index))[0, 1])
        bl.append({"h": "Does it matter for winning?"})
        bl.append({"p": f"Across the league this season, this number's correlation with point differential is {n1(cr, 2)} (1 would mean it moves perfectly with winning margin, 0 not at all). "
                        + ("That's a strong link: it's one of the things separating good teams from bad ones." if abs(cr) >= .5 else "That's a real but partial link." if abs(cr) >= .25 else
                           "That's a weak link this season, which is exactly why it flies under the radar; for a team this far from the pack, it still adds up.")})
    watch = {"fumble": "Watch the loose balls. If they start recovering closer to half, the turnover margin (and maybe the record) moves with it.",
             "fourth": "Watch the next fourth-and-short in plus territory. It's one decision a week, and over a season those decisions add up to a win or more.",
             "proe": f"Watch first down. Their early-down success rate is {pc(o.early_succ)}; if it slips while they keep {'passing' if hi else 'running'} at this rate, the play-calling will draw questions.",
             "redzone": f"Watch the red-zone trips. A touchdown rate of {pc(x)} on {int(o.rz_n)} trips can move a lot in a few games.",
             "penalty": "Watch the pre-snap flags (false starts, offsides, delay of game): they're the purest discipline penalties, and the easiest to fix.",
             "third": "Watch third-and-medium. That's where the gap between their early downs and their third downs will close, one way or the other.",
             "explosive_d": "Watch the deep shots against them. Two or three big plays a game is the difference between a good defense and a leaky one."}[kind]
    bl.append({"h": "What to watch"}); bl.append({"p": watch})
    # compare + last
    bl.append({"h": "How it compares"})
    key = {"fumble": (O, "fum_rec", lambda v: pc(v, 0)), "fourth": (O, "go4", lambda v: pc(v, 0)), "proe": (O, "proe", lambda v: sg(v)), "redzone": (O, "rz", lambda v: pc(v, 0)),
           "penalty": (O, "pen_g", lambda v: n1(v)), "third": (O, "gap3", lambda v: sg(100 * v)), "explosive_d": (Dd, "expl", lambda v: pc(v))}[kind]
    Sx, kk, fmt = key
    top = Sx[kk].dropna().sort_values(ascending=not hi).head(5)
    bl.append(table(["Rank", "Team", "Value"], [[str(i + 1), D["teams"][k]["s"] if k in D["teams"] else k, fmt(v)] for i, (k, v) in enumerate(top.items())]))
    bl.append({"p": f"That's {n1(zz)} standard deviations from the middle of the league."})
    bl.append({"h": "Will it last?"})
    bl.append({"p": {"fumble": "No. Fumble recovery is about as close to pure luck as football gets. Expect it to drift toward 50%.",
                     "fourth": "Yes, as long as the same coach is making the calls. It's a philosophy, not a streak.",
                     "proe": "Yes: play-calling tendencies are among the most stable things in football.",
                     "redzone": "Partly. Red-zone rates swing a lot in small samples and tend to move toward how well a team moves the ball elsewhere.",
                     "penalty": "Mostly. Discipline (or the lack of it) carries from week to week.",
                     "third": "History says the gap closes: third-down rates move toward what the early downs say.",
                     "explosive_d": "Partly. Explosive plays are streaky, but scheme and speed in the secondary are stable."}[kind]})
    good_side = {"fumble": hi, "fourth": hi, "proe": hi, "redzone": hi, "penalty": not hi, "third": hi, "explosive_d": not hi}[kind]
    bl.append({"h": "The good and the bad"})
    bl.append({"p": "**The good:** " + {"fumble": ("those possessions are banked" if hi else "the bounces should start going their way"), "fourth": ("they're squeezing extra points out of every game" if hi else "it's the easiest fix in football: just go for it"),
                                         "proe": ("they're playing the percentages" if hi else "there's an easy fix sitting in the play sheet"), "redzone": ("they're cashing in their chances" if hi else "the offense moves the ball; the finishing should follow"),
                                         "penalty": ("they don't beat themselves" if not hi else "it's fixable without changing a single player"), "third": ("they've converted when it counted" if hi else "better third-down luck is likely ahead"),
                                         "explosive_d": ("offenses have to earn every yard" if not hi else "it's a specific problem, and specific problems can be schemed around")}[kind] + "."})
    bl.append({"p": "**The bad:** " + {"fumble": ("luck runs out" if hi else "those lost possessions don't come back"), "fourth": ("variance: a couple of failed tries in big spots will draw criticism" if hi else "they're leaving points on the field every week"),
                                        "proe": ("predictability can be exploited if the passing game isn't good enough" if hi else "they're making life harder than it needs to be"), "redzone": ("it probably won't hold" if hi else "it's costing them four points at a time"),
                                        "penalty": ("it's a habit, and habits are hard to break mid-season" if hi else "discipline alone doesn't win games"), "third": ("it's the part of their game most likely to slip" if hi else "it's been costing them drives"),
                                        "explosive_d": ("a few chunk plays can still swing a game" if not hi else "it's the fastest way to lose a game you're otherwise winning")}[kind] + "."})
    nl = nxt(D, t)
    if nl: bl.append({"p": nl})
    bl.append(learn())
    title = {"fumble": f"{cap(Ts)} have been the {'luckiest' if hi else 'unluckiest'} team in the NFL with loose balls",
             "fourth": f"{cap(Ts)} are the NFL's {'most aggressive' if hi else 'most cautious'} fourth-down team. Here's what it's worth",
             "proe": f"{cap(Ts)} {'pass' if hi else 'run'} more on early downs than almost anyone. Is it working?",
             "redzone": f"The red-zone number that explains {Ts}",
             "penalty": f"{cap(Ts)} and the penalty problem nobody's talking about" if hi else f"{cap(Ts)} are the NFL's most disciplined team. Here's what it's worth",
             "third": f"{poss_(cap(Ts))} third downs are {'too good' if hi else 'too bad'} to last. Here's why",
             "explosive_d": f"{poss_(cap(Ts))} defense {'gives up' if hi else 'never gives up'} the big play. Here's what it means"}[kind]
    dek = {"fumble": f"{pc(x, 0)} of fumbles recovered. Why that's mostly luck, and what it's worth.", "fourth": f"{int(o.go4_k)} of {int(o.go4_n)} on fourth-and-short in go territory. The coaching decision that settles games.",
           "proe": f"{sg(x)} points of early-down pass rate over expected. The play-calling fingerprint, and whether it works.", "redzone": f"Touchdowns on {pc(x)} of red-zone trips. What it's worth, and whether it lasts.",
           "penalty": f"{n1(x)} flags a game. What it costs.", "third": "Third-down conversions against early-down success: why the gap closes.", "explosive_d": f"{pc(x)} of plays against them go for big gains."}[kind]
    return story(sid, "nfl", "deep", title, dek, bl, team=t, sub="hidden", fact=f"{kind}-{t}")



# ------------------------------------------------------------------------------------------------ a unit: the offense or the defense
def unit_story(D, P, O, Dd, LO, LD, t, nm, story, NOW, side, best):
    m = D["teams"][t]; full, short = m["n"], m["s"]; Tf, Ts = f"The {full}", f"the {short}"; N = len(O); off = side == "offense"
    X, LX = (O, LO) if off else (Dd, LD); x = X.loc[t]
    r = rk(X, t, "epa", high=off)[0]; word = "offense" if off else "defense"
    sid = f"deep-nfl-unit-{side}-{t}-{NOW.strftime('%Y%m%d')}"
    per_g = (x.epa - LX["epa"]) * x.plays / x.games * (1 if off else -1)
    bl = [{"p": f"{Tf} {'gain' if off else 'allow'} {sg(x.epa, 3)} expected points per play, {ordn(r)} of {N} {'offenses' if off else 'defenses'}. Against an average {word}, that's worth {sg(per_g)} points a game."},
          {"p": pick(sid + "h", (f"Points and yards can lie; expected points per play doesn't, because it accounts for down, distance and field position on every snap. Let's take {poss_(Ts)} {word} apart: the passing game, "
                                 "the run game, the big plays, the money downs, the players and what lasts."),
                     f"Here's the full breakdown of the {word}, snap by snap.")},
          {"stats": [["EPA per play", sg(x.epa, 3), f"{ordn(r)} of {N}"], ["Success rate", pc(x.succ), f"{ordn(rk(X, t, 'succ', high=off)[0])}"],
                     ["Explosive plays", pc(x.expl), f"{ordn(rk(X, t, 'expl', high=off)[0])}"], ["Third down", pc(x.third), f"{ordn(rk(X, t, 'third', high=off)[0])}"]]}]
    bl.append({"h": "Pass or run?"})
    pe = (x.pass_epa - LX["pass_epa"]) * x.pass_n / x.games * (1 if off else -1); re_ = (x.rush_epa - LX["rush_epa"]) * x.rush_n / x.games * (1 if off else -1)
    bl.append({"chart": {"type": "cbar", "title": f"{short}: the {word} in expected points a game vs average", "d": 1, "rows": [{"k": "Passing" if off else "Pass defense", "v": round(float(pe), 1)}, {"k": "Running" if off else "Run defense", "v": round(float(re_), 1)}],
                         "note": "Positive helps the team. Sacks, scrambles and interceptions count in the passing numbers."}})
    bl.append({"p": f"{'Through the air' if off else 'Against the pass'}: {sg(x.pass_epa, 3)} EPA per dropback ({ordn(rk(X, t, 'pass_epa', high=off)[0])}), sacks on {pc(x.sack)} of dropbacks, interceptions on {pc(x.int)}. "
                    f"{'On the ground' if off else 'Against the run'}: {sg(x.rush_epa, 3)} EPA per run ({ordn(rk(X, t, 'rush_epa', high=off)[0])}), {pc(x.stuff)} of runs stopped at or behind the line. "
                    + ("The passing game is the engine, which is how modern offenses win." if off and pe > re_ + 1 else "The run game is unusually valuable, which is rarer than people think." if off and re_ > pe else
                       "Stopping the pass is the foundation, and that's the half of defense that matters most." if not off and pe > re_ + 1 else "It's built on stopping the run." if not off else "")})
    bl.append({"h": "Big plays and the money downs"})
    bl.append({"p": f"{pc(x.expl)} of plays {'go' if off else 'against them go'} for big gains (passes of 20+, runs of 10+; league {pc(LX['expl'])}). On third down {'they convert' if off else 'opponents convert'} {pc(x.third)} (league {pc(LX['third'])}), "
                    f"and in the red zone {'they score touchdowns' if off else 'opponents score touchdowns'} on {pc(x.rz)} of trips. " + (f"Third-down rates are streaky; early-down success ({pc(x.early_succ)}) is the steadier read." )})
    ds, dl = drive_stats(P, "posteam" if off else "defteam")
    if t in ds.index:
        q_ = ds.loc[t]
        bl.append({"h": "Drive by drive"})
        bl.append({"p": f"{'Their' if off else 'Opponents\''} drives end in a touchdown {pc(q_.td, 0)} of the time (league {pc(dl.td, 0)}), a field goal {pc(q_.fg, 0)}, a punt {pc(q_.punt, 0)} and a turnover {pc(q_.to, 0)}. "
                        f"{pc(q_.tno, 0)} are three-and-outs (league {pc(dl.tno, 0)}). That's {n1(q_.ppd, 2)} points per drive against a league average of {n1(dl.ppd, 2)}, "
                        f"across {int(q_.n)} drives."})
    half = P[P.play_type.isin(["pass", "run"]) & P.epa.notna() & ((P.posteam == t) if off else (P.defteam == t))]
    h1, h2 = half[half.qtr <= 2].epa.mean(), half[half.qtr.between(3, 4)].epa.mean()
    close_ = half[half.score_differential.abs() <= 8].epa.mean() if "score_differential" in half else float("nan")
    bl.append({"h": "First half, second half"})
    bl.append({"p": f"Before halftime the {word} is at {sg(h1, 3)} EPA per play; after it, {sg(h2, 3)}. "
                    + ((("It gets better after halftime, a sign of a staff that adjusts well." if h2 > h1 + .04 else "It fades after halftime, which usually points at adjustments or depth." if h2 < h1 - .04 else "It's about the same in both halves.")) if off else
                       ("It tightens up after halftime, a sign of good adjustments." if h2 < h1 - .04 else "It wears down after halftime." if h2 > h1 + .04 else "It's about the same in both halves."))
                    + (f" With the game within one score, it's {sg(close_, 3)} per play." if not math.isnan(close_) else "")})
    bl.append({"h": "The players"})
    if off:
        q = qbs(P, t, nm); tg = targets(P, t, nm)
        if len(q): bl.append(table(["Quarterback", "Dropbacks", "EPA/dropback", "CPOE", "Sack rate"], [[r_.name, int(r_.n), sg(r_.epa, 3), sg(r_.cpoe, 1) if not math.isnan(r_.cpoe) else "-", pc(r_.sack)] for r_ in q.head(2).itertuples() if r_.n >= 20]))
        if len(tg): bl.append(table(["Target", "Share", "Yards", "EPA/target"], [[r_.name, pc(r_.share, 0), int(r_.yds), sg(r_.epa / r_.tg, 2)] for r_ in tg.head(5).itertuples()]))
        ru = P[(P.posteam == t) & (P.play_type == "run") & P.rusher_player_id.notna() & P.epa.notna()].groupby("rusher_player_id").agg(n=("epa", "size"), epa=("epa", "mean"), yds=("yards_gained", "sum"), name=("rusher_player_name", "last")).reset_index().sort_values("n", ascending=False)
        if len(ru):
            r0 = ru.iloc[0]; nm0 = nm.get(str(r0.rusher_player_id), r0["name"])
            bl.append({"p": f"The lead back, {nm0}, has {int(r0.n)} carries for {int(r0.yds)} yards at {sg(r0.epa, 3)} EPA per carry."
                            + (f" At quarterback, {q.iloc[0]['name']} is the key: {sg(q.iloc[0].epa, 3)} EPA per dropback." if len(q) else "")})
    else:
        dd = P[(P.defteam == t)]
        full = lambda ser_id, ser_nm: pd.Series([nm.get(str(i), n_) for i, n_ in zip(ser_id, ser_nm)], dtype=object)
        sk1 = full(dd.sack_player_id.dropna(), dd.sack_player_name.dropna()); hs1 = full(pd.concat([dd.half_sack_1_player_id.dropna(), dd.half_sack_2_player_id.dropna()]), pd.concat([dd.half_sack_1_player_name.dropna(), dd.half_sack_2_player_name.dropna()]))
        sacks = sk1.value_counts().add(hs1.value_counts() * .5, fill_value=0).sort_values(ascending=False)
        ints = full(dd.interception_player_id.dropna(), dd.interception_player_name.dropna()).value_counts()
        hits = full(pd.concat([dd.qb_hit_1_player_id.dropna(), dd.qb_hit_2_player_id.dropna()]), pd.concat([dd.qb_hit_1_player_name.dropna(), dd.qb_hit_2_player_name.dropna()])).value_counts()
        txt = ""
        if len(sacks): txt += "The pass rush: " + "; ".join(f"{k} ({n1(v, 1).rstrip('0').rstrip('.')} sacks{', ' + str(int(hits.get(k, 0))) + ' QB hits' if hits.get(k, 0) else ''})" for k, v in sacks.head(3).items()) + ". "
        if len(ints): txt += "The ball hawks: " + "; ".join(f"{k} ({v} INT{'s' if v > 1 else ''})" for k, v in ints.head(3).items()) + ". "
        txt += f"As a team: {int(x.sacks)} sacks and {int(x.ints + x.fl)} takeaways."
        bl.append({"p": txt})
    # game by game
    pl = P[P.play_type.isin(["pass", "run"]) & P.epa.notna()]
    gg = pl[(pl.posteam == t) if off else (pl.defteam == t)].groupby(["week", "game_id"]).agg(epa=("epa", "mean"), opp=("defteam" if off else "posteam", "first")).reset_index().sort_values("week")
    if len(gg) >= 5:
        bl.append({"h": "Week by week"})
        bl.append({"chart": {"type": "bars", "title": f"{short}: {word} EPA per play, every game", "y": "vs league average (positive = good for them)",
                             "bars": [{"x": f"Wk {int(q_.week)}", "v": round(float((q_.epa - LX['epa']) * (1 if off else -1)), 3), "tip": f"vs {q_.opp}: {sg(q_.epa, 3)}"} for q_ in gg.itertuples()]}})
        gd = int(((gg.epa > LX["epa"]) if off else (gg.epa < LX["epa"])).sum())
        bl.append({"p": f"Better than an average {word} in {gd} of {len(gg)} games. Last three: {', '.join(sg(v, 2) for v in gg.epa.tail(3))} EPA per play."})
    bl.append({"h": "How it compares"})
    top5 = X.epa.sort_values(ascending=not (off == best)).head(5)
    bl.append(table(["Rank", "Team", "EPA per play"], [[str(i + 1), D["teams"].get(k, {}).get("s", k), sg(v, 3)] for i, (k, v) in enumerate(top5.items())]))
    bl.append({"h": "What lasts"})
    bl.append({"p": ("Passing efficiency is the most stable thing an offense does, and it follows the quarterback. Turnovers, red-zone rates and third downs swing the most. " if off else
                     "Pass defense varies more from year to year than people expect, and turnovers swing the most of all; pressure and run defense are steadier. ")
                    + f"For {Ts}, the parts to trust most: success rate ({pc(x.succ)}) and EPA per {'dropback' if off else 'dropback allowed'} ({sg(x.pass_epa, 3)})."})
    bl.append({"h": "What it means"})
    bl.append({"p": f"{sg(per_g)} points a game against an average {word} is worth roughly {n1(abs(per_g) * 17 / 35, 1)} wins over a 17-game season (about 35 points of margin is a win). {cap(Ts)} are {m['rec']} and {ordn(m['rk'])} in BFS Power."})
    nl = nxt(D, t)
    if nl: bl.append({"p": nl})
    bl.append(learn())
    title = (f"How {Ts} built {'the best ' + word if r == 1 else 'one of the best ' + word + 's'} in the NFL" if best else f"What's broken in {poss_(Ts)} {word}")
    dek = f"{sg(x.epa, 3)} EPA per play, {ordn(r)} of {N}. Pass vs run, the big plays, the money downs, the players, week by week."
    return story(sid, "nfl", "deep", title, dek, bl, team=t, sub="unit", fact=f"{side}-{t}")


def nfl_deep(D, story, NOW, S, old):
    y = D.get("season") or (NOW.year if NOW.month >= 9 else NOW.year - 1)
    P = load(y, S)
    if P is None or P.empty: return []
    nm = names(S, y)
    O, Dd = team_tables(P); LO, LD = L_(O, Dd)
    O = O[O.index.isin(D["teams"])]; Dd = Dd[Dd.index.isin(D["teams"])]
    def age(s): return (NOW - datetime.datetime.fromisoformat(s.get("first", s["at"]))).total_seconds() / 86400
    TD = NOW.strftime('%Y%m%d'); now_ = lambda s: str(s["id"]).endswith(TD)      # today's piece (rewritten in place); anything older is a past one
    recent = [s for s in old if s.get("sport") == "nfl" and s.get("kind") == "deep"]
    today = {s.get("sub"): s for s in recent if now_(s)}
    out = []; taken = set()
    td = today.get("diagnosis")
    mode = ("good" if any(w in td["title"] for w in ("got this good", "what's real")) else "bad") if td else ("bad" if NOW.date().toordinal() % 2 == 0 else "good")
    cov = {s.get("team") for s in recent if s.get("sub") == "diagnosis" and not now_(s) and age(s) < 35} | {s.get("team") for s in recent if not now_(s) and age(s) < 10}
    cand = []
    for t in O.index:
        if td and t != td.get("team"): continue
        if not td and t in cov: continue
        m = D["teams"][t]; wp = m["w"] / max(m["gp"], 1)
        if not td and mode == "bad" and not (m["P"] < 0 and wp < .5): continue
        if not td and mode == "good" and not (m["P"] > 0 and wp >= .6): continue
        cand.append((-m["P"] if mode == "bad" else m["P"], t))
    if cand:
        try:
            s = diagnosis_story(D, P, O, Dd, LO, LD, max(cand)[1], nm, story, NOW, mode)
            if s: out.append(s); taken.add(s["team"])
        except Exception:
            import traceback; traceback.print_exc()
    th = today.get("hidden")
    used = ({s.get("fact") for s in recent if s.get("sub") == "hidden" and not now_(s) and age(s) < 30} |
            {str(s.get("fact", "")).rsplit("-", 1)[0] + "-k" for s in recent if s.get("sub") == "hidden" and not now_(s) and age(s) < 6})
    try:
        s = hidden_story(D, P, O, Dd, LO, LD, nm, story, NOW, set() if th else used, skip=() if th else taken)
        if s and (not th or s.get("fact") == th.get("fact")): out.append(s)
    except Exception:
        import traceback; traceback.print_exc()
    tu = today.get("unit"); side = "offense" if NOW.date().toordinal() % 2 == 0 else "defense"; best = (NOW.date().toordinal() // 2) % 2 == 0
    if tu: side = str(tu.get("fact", "offense-")).split("-")[0]; best = "broken" not in tu["title"]
    usedu = {s.get("fact") for s in recent if s.get("sub") == "unit" and not now_(s) and age(s) < 30}
    X = O if side == "offense" else Dd; hi = (side == "offense") == best
    up_ = [t for t in X.index if (tu and t == tu.get("team")) or (not tu and t not in taken and f"{side}-{t}" not in usedu)]
    if up_:
        try:
            s = unit_story(D, P, O, Dd, LO, LD, max(up_, key=lambda t: X.loc[t, "epa"] if hi else -X.loc[t, "epa"]), nm, story, NOW, side, best)
            if s: out.append(s)
        except Exception:
            import traceback; traceback.print_exc()
    words = lambda s: sum(len(b["p"].split()) for b in s["blocks"] if "p" in b)
    return [s for s in out if words(s) >= 300]
