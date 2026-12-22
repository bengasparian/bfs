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
from .lasts import r as LR, word as lw, f2, seasons as LN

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
    # fourth-and-short decisions past their own 40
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
        "Nothing about the game situation forces the call, so it shows what a staff prefers.",
        "**Fourth-and-short decisions**: 4th-and-2 or shorter, anywhere from a team's own 40-yard line to the other end zone. Those are the spots where going for it is usually worth more than kicking.",
        "**Fumble luck**: recovering a loose ball is close to a coin flip, so teams that recover far more (or fewer) than half of all fumbles in their games have been lucky (or unlucky)."]}}


def close3(D):
    m = [abs(g[4] - g[5]) for g in D["games"] if g[4] is not None]
    return f"{sum(x <= 3 for x in m)} of the {len(m)}"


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


def trend(rows, short):
    """the last four games against the ones before, for each side of the ball (only a change big enough to notice is called one)"""
    a, b = rows[:-4], rows[-4:]; o0, o1 = np.mean([r[2] for r in a]), np.mean([r[2] for r in b]); d0, d1 = np.mean([r[3] for r in a]), np.mean([r[3] for r in b])
    w = lambda x0, x1, off: "about where it was" if abs(x1 - x0) < .05 else ("better" if (x1 > x0) == off else "worse")
    return (f"Lately (the last four games) the offense has been {w(o0, o1, True)}, {sg(o1, 2)} a play against {sg(o0, 2)} before that, and the defense {w(d0, d1, False)}, {sg(d1, 2)} allowed against {sg(d0, 2)}.")


# ------------------------------------------------------------------------------------------------ diagnosis
def diagnosis_story(D, P, O, Dd, LO, LD, t, nm, story, NOW, mode):
    m = D["teams"][t]; good = mode == "good"; full, short = m["n"], m["s"]
    Tf, Ts = f"The {full}", f"the {short}"
    o, d = O.loc[t], Dd.loc[t]; N = len(O)
    sid = f"deep-nfl-diag-{t}-{NOW.strftime('%Y%m%d')}"
    GG = team_games(D, t)
    bl = [{"p": f"{Tf} are {m['rec']}, scoring {n1(m['pf'])} points a game and allowing {n1(m['pa'])}, and they're {ordn(m['rk'])} in BFS Power."},
          {"p": pick(sid + "h", (f"A record like that can come from the quarterback, the line, the defense, the play-calling or plain bad luck, and usually it's more than one. The play-by-play from all {len(GG)} games "
                                 "lets us put a size on each.") if not good else
                                (f"{len(GG)} games is a small sample, and every winter somebody looks great in December and folds in January. So: how much of what {Ts} have done should you believe?"),
                     f"Every snap of {poss_(Ts)} season, sorted into what it was worth. The verdict is at the end.")},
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
                        f"{oname(D, worstw[1]['opp'])} ({sg(worstw[2], 2)} and {sg(worstw[3], 2)}). " + (trend(rows, short) if len(rows) >= 8 else "")})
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
        if not math.isnan(q0.cpoe): txt += f" His completion rate is {n1(abs(q0.cpoe))} points {'better' if q0.cpoe > 0 else 'worse'} than an average passer's would be on the same throws. " if abs(q0.cpoe) >= .5 else " He completes about as many as an average passer would on the same throws. "
        if rq and rq > len(A) * .7: txt += "That's near the bottom of the league, and no position moves a team's results more. "; blame.append(("qb", q0["name"], 3))
        elif rq and rq <= len(A) * .25: txt += "That's near the top of the league, at the position that moves results most. "
        if len(q) > 1 and q.iloc[1].n >= 60: txt += f"{q.iloc[1]['name']} has also played ({int(q.iloc[1].n)} dropbacks, {sg(q.iloc[1].epa, 3)} EPA each), so this offense has had two different seasons, depending on who was taking the snaps."
        bl.append({"p": txt.strip()})
    # line + weapons
    bl.append({"h": "The line and the weapons"})
    tg = targets(P, t, nm)
    txt = (f"Up front, they've allowed a sack on {pc(o.sack)} of dropbacks ({ordn(rk(O, t, 'sack', False)[0])} of {N}) and {pc(o.stuff)} of runs are stopped at or behind the line ({ordn(rk(O, t, 'stuff', False)[0])}). "
           + ("Both are problems, and they point at the offensive line." if rk(O, t, 'sack', False)[0] > N * .7 and rk(O, t, 'stuff', False)[0] > N * .7 else
              "The pass protection is a problem; some sacks belong to a quarterback who holds the ball, so don't put all of it on the line." if rk(O, t, 'sack', False)[0] > N * .75 else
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
        if pr < -4: flags.append(f"they pass {n1(-pr)} percentage points less than expected on early downs in neutral situations ({ordn(r_pr)} of {N})")
        elif pr > 4: fine.append(f"they pass {n1(pr)} points more than expected on early downs in neutral situations ({ordn(r_pr)} of {N}), the aggressive approach the numbers favor")
    if o.go4_n >= 4:
        lg4 = O.go4_k.sum() / O.go4_n.sum()
        if o.go4 < lg4 - .2: flags.append(f"they went for it on just {int(o.go4_k)} of {int(o.go4_n)} fourth-and-shorts past their own 40 (league {pc(lg4, 0)})")
        elif o.go4 > lg4 + .15: fine.append(f"they went for it on {int(o.go4_k)} of {int(o.go4_n)} fourth-and-shorts past their own 40 (league {pc(lg4, 0)})")
    rp = rk(O, t, "pen_g", False)[0]
    if rp > N * .8: flags.append(f"they're {ordn(rp)} of {N} in penalties ({n1(o.pen_g)} a game, {n1(o.pen_yds_g)} yards)")
    elif rp <= N * .2: fine.append(f"they're one of the least penalized teams ({n1(o.pen_g)} a game)")
    one = [g for g in GG if abs(g["m"]) <= 8]; ow = sum(1 for g in one if g["m"] > 0)
    bl.append({"p": "Nobody outside the building knows the game plan. What the play-by-play does record is the staff's choices: how often they pass when they don't have to, whether they go for it on fourth-and-short, "
                    "and how often the team gets flagged. " + ("The red flags: " + "; ".join(flags) + ". " if flags else "") + (("In the staff's favor: " if flags else "On those, the evidence is good: ") + "; ".join(fine) + ". " if fine else "")
                    + (f"They're {rec(ow, len(one) - ow)} in one-score games." if one else "")})
    bl.append({"p": "Verdict on the staff: " + (("there's a case against them. These are choices, not bounces." if len(flags) >= 2 else "one habit costs them, but it isn't the main reason for the record." if flags else "nothing here says coaching is the main problem.") if not good else
                                                ("they deserve credit. They keep making the choices the numbers favor." if len(fine) >= 2 else "solid. Nothing in the decisions is holding the roster back."))})
    if len(flags) >= 2: blame.append(("coach", None, 1.5))
    # luck
    bl.append({"h": "Luck"})
    lk = m.get("luck") or 0
    txt = f"By point differential, a team like this would usually have about {round(m['w'] - lk)} wins; they have {m['w']}. "
    if not math.isnan(o.fum_rec) and o.fum_n >= 8:
        txt += f"They've recovered {pc(o.fum_rec, 0)} of the {int(o.fum_n)} fumbles in their games. " + ("That's well above half, and across the last ten seasons a team's recovery rate in the first half of a year has told you nothing about the second." if o.fum_rec > .6 else "That's well below half, and across the last ten seasons a team's recovery rate in the first half of a year has told you nothing about the second." if o.fum_rec < .4 else "")
    gap = o.third - LO["third"] - (o.early_succ - LO["early_succ"]) * 1.5
    if abs(gap) > .05: txt += f" Their third-down rate ({pc(o.third)}) is {'better' if gap > 0 else 'worse'} than their early-down play would predict; a gap like that usually narrows, because both numbers get pulled back toward average."
    bl.append({"p": txt.strip()})
    if not good:
        bl.append({"h": "What's working"})
        ok = []
        if srt[-1][1] > .5: ok.append(f"their {srt[-1][0].lower()} is above average ({sg(srt[-1][1])} a game)")
        if len(tg) and tg.iloc[0].epa / tg.iloc[0].tg > .15: ok.append(f"{tg.iloc[0]['name']} has been productive ({sg(tg.iloc[0].epa / tg.iloc[0].tg, 2)} EPA a target)")
        if d.sacks >= Dd.sacks.quantile(.7): ok.append(f"the pass rush has {int(d.sacks)} sacks")
        if lk <= -1: ok.append("they've been unlucky in close games, and that tends to turn")
        bl.append({"p": ("Not everything is broken: " + "; ".join(ok) + "." if ok else "Not much, on these numbers. No unit is above average.")})
        bl.append({"h": "What would change things"})
        fx_ = [f"fix the {srt[0][0].lower()}, the biggest leak: {n1(abs(srt[0][1]))} expected points a game worse than average"]
        if any(b_[0] == "qb" for b_ in blame): fx_.append("find a quarterback; nothing else on this list matters as much in the long run")
        if any(b_[0] == "line" for b_ in blame): fx_.append("protect the passer (or get the ball out faster), because a sack ends most drives")
        if not math.isnan(pr) and pr < -4: fx_.append("pass more on early downs, which costs nothing")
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
        bl.append({"p": "Splitting the blame, biggest share first: " + "; ".join(f"**{cap(p[0])}** ({p[2]})" for p in parts[:4]) + "." if parts else "No single culprit stands out; it's a lot of small things."})
    else:
        risks = []
        if lk >= 1: risks.append(f"they've won about {round(lk)} more games than their margin suggests")
        if not math.isnan(o.fum_rec) and o.fum_rec > .6 and o.fum_n >= 8: risks.append(f"they've recovered {pc(o.fum_rec, 0)} of fumbles")
        if srt[0][1] < -1: risks.append(f"their {srt[0][0].lower()} is a weakness ({n1(abs(srt[0][1]))} expected points a game worse than average)")
        if o.ints + o.fl >= (O.ints + O.fl).quantile(.75): risks.append(f"they've given the ball away {int(o.ints + o.fl)} times, more than most teams")
        if d.ints >= Dd.ints.quantile(.85): risks.append(f"the defense has {int(d.ints)} interceptions, and interceptions carry over from one half of a season to the next less than almost anything else (r = {f2(LR('nfl', 'd_int') or 0)})")
        bl.append({"p": ("What could derail it: " + "; ".join(risks) + "." if risks else "None of the usual warning signs are here: no weak unit, no fumble luck, no string of close wins.")})
    nl = nxt(D, t)
    if nl: bl.append({"p": nl})
    bl.append(learn())
    title = (pick(sid + "t", f"What's actually wrong with {Ts}? A snap-by-snap diagnosis", f"Why {Ts} are {m['rec']}: quarterback, line, defense, coaching or luck?") if not good else
             pick(sid + "t", f"How {Ts} got this good, and whether it lasts", f"Inside {Ts} at {m['rec']}: what's real and what isn't"))
    dek = ("EPA by unit, the quarterback, the line and the weapons, the coaching decisions, luck, and a verdict on who's to blame." if not good else
           "EPA by unit, the quarterback, the coaching decisions, and the risks.")
    return story(sid, "nfl", "deep", title, dek, bl, team=t, sub="diagnosis")


def early_txt(P):
    n = P[P.down.isin([1, 2]) & P.wp.between(.2, .8) & (P.qtr <= 3) & P.play_type.isin(["pass", "run"]) & P.epa.notna()]
    a, b = n[n.qb_dropback == 1].epa.mean(), n[n.qb_dropback != 1].epa.mean()
    return (f"Early downs with the score close are when a staff shows its hand, because nothing is forcing it to throw. League-wide this season those dropbacks have been worth {sg(a, 3)} expected points each and those runs {sg(b, 3)}, "
            + ("so the average team gives something up every time it hands off. That doesn't mean never run. It means a team needs a good reason to run more than most." if a > b else "so this year the usual edge for passing hasn't been there."))


def go_txt(P):
    """what going for it and kicking have been worth across the league this season, on the same fourth-and-shorts"""
    f = P[(P.down == 4) & (P.ydstogo <= 2) & (P.yardline_100 <= 60) & P.epa.notna()]
    go, k = f[f.play_type.isin(["pass", "run"])], f[f.play_type.isin(["punt", "field_goal"])]
    return (f"The whole league is a decent test of that choice. On these fourth-and-shorts this season, teams that went for it converted {pc(go.fourth_down_converted.fillna(0).mean(), 0)} of the time and averaged {sg(go.epa.mean(), 2)} expected points a try. "
            f"Teams that kicked averaged {sg(k.epa.mean(), 2)}. Coaches pick their spots, so that isn't a clean experiment, but going for it also came out ahead in every season from 2016 to 2025. The call belongs to one person, the head coach.")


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
        bl.append({"p": f"Who falls on a loose ball is close to a coin flip. We checked it on the last {LN('nfl') or 10} seasons: the correlation between a team's recovery rate in the first half of a year and in the second half "
                        f"is {f2(LR('nfl', 'o_fum_rec') or 0)}, which is to say none. Forcing fumbles may be a skill. Landing on them isn't, so a team this far from half has been handed possessions, or robbed of them."})
        swing = (x - .5) * o.fum_n
        bl.append({"stats": [["Fumbles in their games", str(int(o.fum_n)), ""], ["Recovered", pc(x, 0), f"league {pc(mu, 0)}"], ["Extra possessions", sg(swing, 0), "vs a coin flip"]]})
        bl.append({"h": "What it's worth"})
        bl.append({"p": f"Compared with a coin flip, that's about {abs(round(swing))} possessions {'gained' if swing > 0 else 'lost'}. A turnover is worth roughly four to five points in expected points, so that's on the order of "
                        f"{round(abs(swing) * 4.5)} points over the season, about {n1(abs(swing) * 4.5 / max(o.games, 1))} a game. {close3(D)} NFL games this season have been decided by a field goal or less, so that's enough to flip one."})
        if abs(lk) >= 1 and (lk > 0) == (swing > 0): bl.append({"p": f"Their record is about {round(abs(lk))} win{'s' if round(abs(lk)) > 1 else ''} {'better' if lk > 0 else 'worse'} than their point margin suggests, and the loose balls are probably part of why."})
    elif kind == "fourth":
        lg4 = O.go4_k.sum() / O.go4_n.sum()
        bl.append({"p": f"On fourth-and-2 or shorter, anywhere past their own 40, {Ts} have gone for it {int(o.go4_k)} times out of {int(o.go4_n)}: {pc(x, 0)}. The league as a whole goes {pc(lg4, 0)} of the time."})
        bl.append({"p": go_txt(P)})
        f4 = P[(P.posteam == t) & (P.down == 4) & (P.ydstogo <= 2) & (P.yardline_100 <= 60) & P.play_type.isin(["pass", "run"])]
        conv = f4.fourth_down_converted.fillna(0).sum()
        bl.append({"stats": [["Went for it", f"{int(o.go4_k)} of {int(o.go4_n)}", f"league {pc(lg4, 0)}"], ["Converted", f"{int(conv)} of {len(f4)}", ""], ["Their rank", f"{ordn(rk(O, t, 'go4')[0])} of {N}", "in aggressiveness"]]})
        kicks = P[(P.posteam == t) & (P.down == 4) & (P.ydstogo <= 2) & (P.yardline_100 <= 60) & P.play_type.isin(["punt", "field_goal"])]
        if len(kicks):
            bl.append({"p": f"The times they didn't go: {plural(int((kicks.play_type == 'punt').sum()), 'punt')} and {plural(int((kicks.play_type == 'field_goal').sum()), 'field goal attempt')} on fourth-and-short in that part of the field"
                            + (f", including a punt from the opponent's {int(kicks[kicks.play_type == 'punt'].yardline_100.min())}." if (kicks.play_type == 'punt').any() and kicks[kicks.play_type == 'punt'].yardline_100.min() <= 45 else ".")})
        bl.append({"p": ("It changes third down too. A team that knows it has a fourth down in its pocket can run on 3rd-and-4." if hi else
                         "Few things in football are this much in a staff's own hands. Nobody has to get faster or healthier for this number to change.")})
    elif kind == "proe":
        rr = rk(O, t, 'proe')[0] if hi else N + 1 - rk(O, t, 'proe')[0]
        bl.append({"p": f"On first and second down, with the game still in the balance, {Ts} pass {n1(abs(x))} percentage points {'more' if x > 0 else 'less'} often than an average team would in the same situations. "
                        f"That's {('the most' if hi else 'the least') if rr == 1 else ordn(rr) + ('-most' if hi else '-least')} pass-heavy approach in the league."})
        bl.append({"p": early_txt(P)})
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
                            f"That's a gap of {n1(abs(pe - re_), 3)} a play in favor of {'throwing' if pe > re_ else 'running'} (more passing would also mean defenses expecting it, so don't read it as free points)."})
    elif kind == "redzone":
        bl.append({"p": f"{Tf} score touchdowns on {pc(x)} of their trips inside the 20. The league average is {pc(mu)}. Over {int(o.rz_n)} red-zone trips, that's "
                        f"about {abs(round((x - mu) * o.rz_n))} touchdowns {'more' if hi else 'fewer'} than an average team would have."})
        bl.append({"p": f"Settling for three instead of seven costs four points every time. It's also one of the least reliable numbers in football. Over the last {LN('nfl') or 10} seasons, a team's touchdown rate in the first half of a year had a correlation "
                        f"of only {f2(LR('nfl', 'o_rz') or 0)} with its rate in the second half. How well it moved the ball everywhere else did a better job of predicting it ({f2(LR('nfl', 'o_epa_to_rz') or 0)})."})
        bl.append({"p": f"Everywhere else, their offense is at {sg(o.epa, 3)} EPA per play ({ordn(rk(O, t, 'epa')[0])} of {N}). "
                        + ("So the red zone is running ahead of the rest of the offense, which usually means it cools off." if hi and rk(O, t, 'epa')[0] > N / 3 else
                           "So the red zone is lagging behind the rest of the offense, which usually means it improves." if not hi and rk(O, t, 'epa')[0] < 2 * N / 3 else
                           "That fits the rest of the offense, so some of this is real, even if the exact number isn't.")})
        bl.append({"p": f"In points: about {abs(round((x - mu) * o.rz_n * 4))} over the season, roughly {n1(abs((x - mu) * o.rz_n * 4) / o.games)} a game."})
        z20 = P[(P.posteam == t) & (P.yardline_100 <= 20) & P.play_type.isin(["pass", "run"]) & P.epa.notna()]; al = P[(P.yardline_100 <= 20) & P.play_type.isin(["pass", "run"]) & P.epa.notna()]
        if len(z20) >= 40:
            td = z20[z20.touchdown.fillna(0) == 1]; who = pd.concat([td[td.pass_touchdown == 1].receiver_player_id, td[td.rush_touchdown == 1].rusher_player_id]).dropna().value_counts().head(3)
            bl.append({"p": f"Inside the 20 they throw on {pc((z20.qb_dropback == 1).mean(), 0)} of plays (league {pc((al.qb_dropback == 1).mean(), 0)}) and average {sg(z20[z20.qb_dropback == 1].epa.mean(), 2)} EPA when they do, {sg(z20[z20.qb_dropback != 1].epa.mean(), 2)} when they run."
                            + (" The most touchdowns from there: " + "; ".join(f"{nm.get(str(i), '')} ({int(v)})" for i, v in who.items() if nm.get(str(i))) + "." if len(who) else "")})
    elif kind == "penalty":
        bl.append({"p": f"{Tf} are flagged {n1(x)} times a game for {n1(o.pen_yds_g)} yards, {'the most' if hi and rk(O, t, 'pen_g')[0] == 1 else 'the fewest' if not hi and rk(O, t, 'pen_g', False)[0] == 1 else 'among the most' if hi else 'among the fewest'} in the league (average {n1(mu)})."})
        bl.append({"p": f"A hold wipes out a gain and leaves the offense 20 yards from the sticks. A pass interference call can hand over 40 yards at once. How much of it is a team's character? Some: over the last {LN('nfl') or 10} seasons, "
                        f"flags per game in the first half of a year had a correlation of {f2(LR('nfl', 'o_pen_g') or 0)} with the second half. There's a habit in there, with a lot of officiating and luck on top."})
        pen = P[(P.penalty == 1) & (P.penalty_team == t)]
        if "penalty_type" in P.columns and len(pen):
            top = pen.penalty_type.value_counts().head(3)
            ex = pen.epa.where(pen.posteam == t, -pen.epa).dropna(); al = P[(P.penalty == 1) & P.penalty_team.notna() & P.epa.notna()]; ae = al.epa.where(al.posteam == al.penalty_team, -al.epa)
            bl.append({"p": "The most common flags: " + "; ".join(f"{k.lower()} ({v})" for k, v in top.items()) + f". On average, a play with a flag on them has cost {n1(-ex.mean(), 2)} expected points (league {n1(-ae.mean(), 2)}). "
                            f"Add up all {len(pen)} and it comes to {n1(-ex.sum() / o.games)} points a game, against {n1(-ae.sum() / O.games.sum())} for the average team."})
    elif kind == "third":
        bl.append({"p": f"{Tf} convert {pc(o.third)} of their third downs ({ordn(rk(O, t, 'third')[0])} of {N}). On first and second down, their success rate is {pc(o.early_succ)} ({ordn(rk(O, t, 'early_succ')[0])}). "
                        f"Those two numbers usually travel together, and for {Ts} they don't."})
        bl.append({"p": f"So which one should you believe? Both, about equally. Over the last {LN('nfl') or 10} seasons, a team's third-down rate in the second half of the year was predicted just as well by its early-down success in the first half "
                        f"(a correlation of {f2(LR('nfl', 'o_early_to_third') or 0)}) as by its own third-down rate ({f2(LR('nfl', 'o_third') or 0)}). When the two disagree, the best guess is somewhere in between."})
        bl.append({"p": ("Their third-down rate is running ahead of their early downs, so some of it should fade." if hi else
                         "Their third-down rate is lagging behind their early downs, so it should pick up.")})
        td3 = P[(P.down == 3) & P.play_type.isin(["pass", "run"])]; mine = td3[td3.posteam == t]
        bk = lambda d: [d[d.ydstogo <= 3], d[d.ydstogo.between(4, 7)], d[d.ydstogo >= 8]]
        cv = lambda d: d.third_down_converted.fillna(0).mean()
        if len(mine) >= 60:
            bl.append(table(["Third down and...", "Tries", "Converted", "League"], [[lab, str(len(a)), pc(cv(a), 0) if len(a) else "-", pc(cv(b), 0)] for lab, a, b in zip(("3 or less", "4 to 7", "8 or more"), bk(mine), bk(td3))]))
            bl.append({"p": f"Distance is the first thing to check, because third-and-2 and third-and-11 are different jobs. Their average third down is {n1(mine.ydstogo.mean())} yards to go; the league's is {n1(td3.ydstogo.mean())}."})
    elif kind == "explosive_d":
        bl.append({"p": f"{pc(x)} of the plays run against {poss_(Ts)} defense go for big gains (passes of 20+ yards, runs of 10+). The league average is {pc(mu)}."})
        bl.append({"p": "A defense can win most snaps and still lose if it gives up three or four of these. A defense that doesn't give them up makes the offense go 75 yards the slow way, and there are a lot of places to stall on the way."})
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
                        + ("That's a strong link." if abs(cr) >= .5 else "That's a real but partial link." if abs(cr) >= .25 else
                           "That's next to nothing. Plenty of teams win without it, so this describes how they play more than why they win or lose." if abs(cr) < .1 else "That's a weak link. Plenty of teams win without it, so treat this as one piece of a team and not the explanation for its record.")})
    watch = {"fumble": "Watch the loose balls. If they start recovering closer to half, the turnover margin (and maybe the record) moves with it.",
             "fourth": "Watch the next fourth-and-short past midfield. It comes up about once a week.",
             "proe": f"Watch first down. Their early-down success rate is {pc(o.early_succ)}; if it slips while they keep {'passing' if hi else 'running'} at this rate, the play-calling will draw questions.",
             "redzone": f"Watch the red-zone trips. A touchdown rate of {pc(x)} on {int(o.rz_n)} trips can move a lot in a few games.",
             "penalty": "Watch the pre-snap flags (false starts, offsides, delay of game): they're the purest discipline penalties, and the easiest to fix.",
             "third": "Watch third-and-medium, where there's the most room for the rate to move.",
             "explosive_d": "Watch the deep shots against them. Two or three big plays a game is the difference between a good defense and a leaky one."}[kind]
    bl.append({"h": "What to watch"}); bl.append({"p": watch})
    # compare + last
    bl.append({"h": "How it compares"})
    key = {"fumble": (O, "fum_rec", lambda v: pc(v, 0)), "fourth": (O, "go4", lambda v: pc(v, 0)), "proe": (O, "proe", lambda v: sg(v)), "redzone": (O, "rz", lambda v: pc(v, 0)),
           "penalty": (O, "pen_g", lambda v: n1(v)), "third": (O, "gap3", lambda v: sg(100 * v)), "explosive_d": (Dd, "expl", lambda v: pc(v))}[kind]
    Sx, kk, fmt = key
    top = Sx[kk].dropna().sort_values(ascending=not hi).head(5)
    bl.append(table(["", "Team", "Value"], [[str(i + 1), D["teams"][k]["s"] if k in D["teams"] else k, fmt(v)] for i, (k, v) in enumerate(top.items())]))
    full_ = Sx[kk].dropna().sort_values(ascending=not hi); pct_ = kind in ("fumble", "fourth", "redzone", "third", "explosive_d")
    bl.append({"chart": {"type": "bars", "title": {"fumble": "Share of fumbles recovered", "fourth": "How often teams go for it on fourth-and-short", "proe": "Early-down passing against expectation", "redzone": "Red-zone trips that end in a touchdown", "penalty": "Penalties a game",
                                                   "third": "Third downs against what early downs predict", "explosive_d": "Big plays allowed"}[kind] + ", all " + str(len(full_)) + " teams", "y": "percentage points" if kind in ("proe", "third") else "percent" if pct_ else "a game", "of": "team",
                         "bars": [{"x": k, "v": round(float(v) * (100 if pct_ else 1), 1), "hi": k == t, "tip": f"{D['teams'][k]['s'] if k in D['teams'] else k}: {fmt(v)}"} for k, v in full_.items()]}})
    bl.append({"p": f"That's {n1(abs(x - mu) / sd)} standard deviations from the middle of the league. In a group of 32, you'd expect the most extreme team to be a little over 2 away just by chance, so {'this is a real outlier' if abs(x - mu) / sd >= 2.6 else 'keep that in mind before reading too much into it'}."})
    bl.append({"h": "Will it last?"})
    bl.append({"p": {"fumble": "No. Expect the next loose balls to split about evenly, whatever happened to the last ones.",
                     "fourth": "Less surely than you'd think. These spots come up about once a game, so the rate jumps around: " + (f"the correlation between a team's first half and second half of a season is {f2(LR('nfl', 'o_go4') or 0)}. The coach's preference is real, the exact percentage isn't settled."),
                     "proe": f"Mostly. Of everything we've tested, few football numbers hold up as well from one half of a season to the next (a correlation of {f2(LR('nfl', 'o_proe') or 0)} over the last {LN('nfl') or 10} years).",
                     "redzone": "Probably not at this level. The offense everywhere else on the field is the better guide.",
                     "penalty": "Some of it. Expect them to stay on the same side of average, but closer to it.",
                     "third": "The gap, probably not. Expect the third-down rate and the early-down rate to meet somewhere in the middle.",
                     "explosive_d": f"Partly. The correlation between a defense's first and second half on this number is {f2(LR('nfl', 'd_expl') or 0)} over the last {LN('nfl') or 10} seasons: a real tendency with a lot of noise."}[kind]})
    good_side = {"fumble": hi, "fourth": hi, "proe": hi, "redzone": hi, "penalty": not hi, "third": hi, "explosive_d": not hi}[kind]
    bl.append({"h": "The good and the bad"})
    bl.append({"p": "**The good:** " + {"fumble": ("those possessions are banked" if hi else "the bounces should start going their way"), "fourth": ("every extra down is another chance to score" if hi else "it can change this Sunday, with no roster move at all"),
                                         "proe": ("they're playing the percentages" if hi else "nothing about the roster has to change to fix it"), "redzone": ("they're cashing in their chances" if hi else "the offense moves the ball; the finishing should follow"),
                                         "penalty": ("they don't beat themselves" if not hi else "it's fixable without changing a single player"), "third": ("they've converted when it counted" if hi else "better third-down luck is likely ahead"),
                                         "explosive_d": ("offenses have to earn every yard" if not hi else "the rest of the defense may be better than the points allowed suggest")}[kind] + "."})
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
             "redzone": f"{cap(Ts)} in the red zone: {pc(x, 0)} touchdowns, and why that number moves",
             "penalty": f"{cap(Ts)} keep getting flagged. Here's what it's costing" if hi else f"{cap(Ts)} are the NFL's most disciplined team. Here's what it's worth",
             "third": f"{poss_(cap(Ts))} third downs don't match the rest of their offense. Which one is real?",
             "explosive_d": f"{poss_(cap(Ts))} defense {'gives up' if hi else 'never gives up'} the big play. Here's what it means"}[kind]
    dek = {"fumble": f"{pc(x, 0)} of fumbles recovered. Why that's mostly luck, and what it's worth.", "fourth": f"{int(o.go4_k)} of {int(o.go4_n)} on fourth-and-short past their own 40. What going for it has been worth this season.",
           "proe": f"{sg(x)} points of early-down pass rate over expected. The play-calling fingerprint, and whether it works.", "redzone": f"Touchdowns on {pc(x)} of red-zone trips. What it's worth, and whether it lasts.",
           "penalty": f"{n1(x)} flags a game. What it costs.", "third": "Third-down conversions against early-down success: which one to believe.", "explosive_d": f"{pc(x)} of plays against them go for big gains."}[kind]
    return story(sid, "nfl", "deep", title, dek, bl, team=t, sub="hidden", fact=f"{kind}-{t}")



def lasting(off):
    """what an offense or a defense keeps from one half of a season to the next, measured"""
    k = "o_" if off else "d_"; v = lambda q: LR("nfl", k + q) or 0; n = LN("nfl") or 10
    if off: return (f"We split each of the last {n} seasons in half and asked how well the first half predicted the second (1 is perfectly, 0 is not at all). EPA per play came out at {f2(v('epa'))}, success rate {f2(v('succ'))}, passing {f2(v('pass_epa'))}, "
                    f"rushing {f2(v('rush_epa'))}, third downs {f2(v('third'))}, red-zone touchdowns {f2(v('rz'))} and interceptions {f2(v('int'))}. An offense mostly keeps being what it was. Its red-zone rate and its interceptions are close to starting over.")
    return (f"Less than you'd expect. We split each of the last {n} seasons in half and asked how well the first half predicted the second (1 is perfectly, 0 is not at all). For defenses, success rate came out at {f2(v('succ'))}, EPA per play {f2(v('epa'))}, pass defense {f2(v('pass_epa'))}, "
            f"run defense {f2(v('rush_epa'))}, sack rate {f2(v('sack'))}, third downs {f2(v('third'))} and interceptions {f2(v('int'))}. Offense carries over better than any of them ({f2(LR('nfl', 'o_epa') or 0)}).")


def passrun(off, pe, ru):
    """which half of a unit is doing the work (or the damage), from the two parts in points a game against average"""
    a, b = ("passing game", "run game") if off else ("pass defense", "run defense"); hi, lo = ((a, pe), (b, ru)) if pe >= ru else ((b, ru), (a, pe))
    if hi[1] > .7 and lo[1] > .7: return f"Both halves are better than average, with the {hi[0]} worth more."
    if hi[1] < -.7 and lo[1] < -.7: return f"Both halves are worse than average, and the {lo[0]} is costing more."
    if hi[1] > .7: return f"The {hi[0]} is carrying this. The {lo[0]} is {'a problem' if lo[1] < -.7 else 'about average'}."
    if lo[1] < -.7: return f"The damage is in the {lo[0]}. The {hi[0]} is about average."
    return "Neither half is far from average."


# ------------------------------------------------------------------------------------------------ a unit: the offense or the defense
def unit_story(D, P, O, Dd, LO, LD, t, nm, story, NOW, side, best):
    m = D["teams"][t]; full, short = m["n"], m["s"]; Tf, Ts = f"The {full}", f"the {short}"; N = len(O); off = side == "offense"
    X, LX = (O, LO) if off else (Dd, LD); x = X.loc[t]
    r = rk(X, t, "epa", high=off)[0]; word = "offense" if off else "defense"
    sid = f"deep-nfl-unit-{side}-{t}-{NOW.strftime('%Y%m%d')}"
    per_g = (x.epa - LX["epa"]) * x.plays / x.games * (1 if off else -1)
    bl = [{"p": f"{Tf} {'gain' if off else 'allow'} {sg(x.epa, 3)} expected points per play, {ordn(r)} of {N} {'offenses' if off else 'defenses'}. That's {n1(abs(per_g))} points a game {'better' if per_g > 0 else 'worse'} than an average {word}."},
          {"p": pick(sid + "h", (f"That number already accounts for down, distance and field position, so a 40-yard drive that ends in a punt doesn't get credit it didn't earn. Here's where {poss_(Ts)} {word} {'makes' if best == off else 'loses' if off else 'saves' if best else 'gives up'} its points: "
                                 "through the air, on the ground, on big plays and on third down."),
                     f"Where does it come from, and how much of it should carry over? {N} teams have been through the same math, so most of the numbers below come with a rank.")},
          {"stats": [["EPA per play", sg(x.epa, 3), f"{ordn(r)} of {N}"], ["Success rate", pc(x.succ), f"{ordn(rk(X, t, 'succ', high=off)[0])}"],
                     ["Explosive plays", pc(x.expl), f"{ordn(rk(X, t, 'expl', high=off)[0])}"], ["Third down", pc(x.third), f"{ordn(rk(X, t, 'third', high=off)[0])}"]]}]
    bl.append({"h": "Pass or run?"})
    pe = (x.pass_epa - LX["pass_epa"]) * x.pass_n / x.games * (1 if off else -1); re_ = (x.rush_epa - LX["rush_epa"]) * x.rush_n / x.games * (1 if off else -1)
    bl.append({"chart": {"type": "cbar", "title": f"{short}: the {word} in expected points a game vs average", "d": 1, "rows": [{"k": "Passing" if off else "Pass defense", "v": round(float(pe), 1)}, {"k": "Running" if off else "Run defense", "v": round(float(re_), 1)}],
                         "note": "Positive helps the team. Sacks, scrambles and interceptions count in the passing numbers."}})
    bl.append({"p": f"{'Through the air' if off else 'Against the pass'}: {sg(x.pass_epa, 3)} EPA per dropback ({ordn(rk(X, t, 'pass_epa', high=off)[0])}), sacks on {pc(x.sack)} of dropbacks, interceptions on {pc(x.int)}. "
                    f"{'On the ground' if off else 'Against the run'}: {sg(x.rush_epa, 3)} EPA per run ({ordn(rk(X, t, 'rush_epa', high=off)[0])}), {pc(x.stuff)} of runs stopped at or behind the line. "
                    + passrun(off, pe, re_)})
    bl.append({"h": "Big plays and the money downs"})
    bl.append({"p": f"{pc(x.expl)} of plays {'go' if off else 'against them go'} for big gains (passes of 20+, runs of 10+; league {pc(LX['expl'])}). On third down {'they convert' if off else 'opponents convert'} {pc(x.third)} (league {pc(LX['third'])}), "
                    f"and in the red zone {'they score touchdowns' if off else 'opponents score touchdowns'} on {pc(x.rz)} of trips. " + (f"On first and second down {'they succeed' if off else 'offenses succeed'} on {pc(x.early_succ)} of plays." )})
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
                    + ((("It gets better after halftime." if h2 > h1 + .04 else "It fades after halftime." if h2 < h1 - .04 else "It's about the same in both halves.")) if off else
                       ("It tightens up after halftime." if h2 < h1 - .04 else "It wears down after halftime." if h2 > h1 + .04 else "It's about the same in both halves."))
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
                            + (f" {q.iloc[0]['name']} has been worth {sg(q.iloc[0].epa, 3)} per dropback." if len(q) else "")})
    else:
        dd = P[(P.defteam == t)]
        full = lambda ser_id, ser_nm: pd.Series([nm.get(str(i), n_) for i, n_ in zip(ser_id, ser_nm)], dtype=object)
        sk1 = full(dd.sack_player_id.dropna(), dd.sack_player_name.dropna()); hs1 = full(pd.concat([dd.half_sack_1_player_id.dropna(), dd.half_sack_2_player_id.dropna()]), pd.concat([dd.half_sack_1_player_name.dropna(), dd.half_sack_2_player_name.dropna()]))
        sacks = sk1.value_counts().add(hs1.value_counts() * .5, fill_value=0).sort_values(ascending=False)
        ints = full(dd.interception_player_id.dropna(), dd.interception_player_name.dropna()).value_counts()
        hits = full(pd.concat([dd.qb_hit_1_player_id.dropna(), dd.qb_hit_2_player_id.dropna()]), pd.concat([dd.qb_hit_1_player_name.dropna(), dd.qb_hit_2_player_name.dropna()])).value_counts()
        txt = ""
        if len(sacks): txt += "The pass rush: " + "; ".join(f"{k} ({n1(v, 1).rstrip('0').rstrip('.')} sacks{', ' + str(int(hits.get(k, 0))) + ' QB hits' if hits.get(k, 0) else ''})" for k, v in sacks.head(3).items()) + ". "
        if len(ints): txt += "Interceptions: " + "; ".join(f"{k} ({v})" for k, v in ints.head(3).items()) + ". "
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
    bl.append(table(["Rank", "Team", "EPA per play"], [[str(i + 1 if best else N - i), D["teams"].get(k, {}).get("s", k), sg(v, 3)] for i, (k, v) in enumerate(top5.items())]))
    bl.append({"h": "What lasts"})
    bl.append({"p": lasting(off) + f" For {Ts}, that makes {'EPA per play' if off else 'success rate'} ({sg(x.epa, 3) if off else pc(x.succ)}, {ordn(r if off else rk(X, t, 'succ', high=off)[0])}) the number to hold on to."})
    bl.append({"h": "What it means"})
    bl.append({"p": f"Being {n1(abs(per_g))} points a game {'better' if per_g > 0 else 'worse'} than an average {word} is worth about {n1(abs(per_g) * 17 / 35, 1)} {'wins' if per_g > 0 else 'losses'} over a 17-game season, at roughly 35 points of margin to a win. {cap(Ts)} are {m['rec']} and {ordn(m['rk'])} in BFS Power."})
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
