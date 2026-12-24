"""Numbers behind BFS's deep basketball pieces (NBA, WNBA, men's college): every figure a deep story quotes is computed here
from the open ESPN box scores (sportsdataverse player and team box scores) and BFS's own ratings (data/{sport}.json).

Definitions (the same ones analysts use):
  possessions   = average of both teams' FGA - ORB + TOV + 0.44 x FTA, per game
  offense       = points scored per 100 possessions; defense = points allowed per 100 possessions; net = offense - defense
  eFG%          = (FGM + 0.5 x 3PM) / FGA                       TOV% = turnovers per possession
  ORB%          = ORB / (ORB + opponent DRB)                     FT rate = FTM / FGA
  TS%           = PTS / (2 x (FGA + 0.44 x FTA))
  USG%          = share of the team's possessions a player uses while on the floor (FGA + 0.44 FTA + TOV)
  on/off        = team point margin per 48 (40 in college and the WNBA) with the player on the floor, minus with him off,
                  over the games he played (from the box score plus-minus; college box scores have no plus-minus)
  factor points = what each of the four factors is worth in points per 100 possessions against the league average:
                  shooting (eFG% - lg) x 2 x FGA/100 poss; turnovers -(TOV% - lg) x 100 x league points per possession;
                  offensive rebounds (ORB% - lg) x missed FG/100 poss x league points per possession; free throws
                  (FT rate - lg) x FGA/100 poss. The defensive four are the same with the opponents' numbers, sign flipped.
"""
import math
import numpy as np, pandas as pd
from .qualified import cup_ids

PERIOD = {"nba": 48, "wnba": 40, "ncaam": 40}
ROT = {"nba": 22, "wnba": 20, "ncaam": 22}          # minutes a game that make a player a regular
BIG_LEAD = {"nba": 12, "wnba": 10, "ncaam": 12}      # a lead that "should" hold
CLOSE = {"nba": 5, "wnba": 5, "ncaam": 5}
TEAMBOX = {"nba": "espn_nba_team_boxscores", "wnba": "espn_wnba_team_boxscores", "ncaam": "espn_mens_college_basketball_team_boxscores"}
PLAYERBOX = {"nba": "espn_nba_player_boxscores", "wnba": "espn_wnba_player_boxscores", "ncaam": "espn_mens_college_basketball_player_boxscores"}


def _n(d, c):
    return pd.to_numeric(d[c], errors="coerce").fillna(0.0) if c in d.columns else pd.Series(0.0, index=d.index)


def load(sport, season, sdv):
    """(team-game frame, player-game frame) for this season's regular season and playoffs, or (None, None)"""
    tb = sdv(TEAMBOX[sport], f"team_box_{season}", refresh=True)
    pb = sdv(PLAYERBOX[sport], f"player_box_{season}", refresh=True)
    if tb is None or pb is None or not len(tb) or not len(pb): return None, None
    tb = tb[tb.season_type.isin([2, 3])].copy(); pb = pb[pb.season_type.isin([2, 3])].copy()
    # a row without a game, team or player id (it happens in some seasons' files) can't be used, and must not stop the rest
    tb = tb[pd.to_numeric(tb.game_id, errors="coerce").notna() & pd.to_numeric(tb.team_id, errors="coerce").notna() & pd.to_numeric(tb.opponent_team_id, errors="coerce").notna()].copy()
    pb = pb[pd.to_numeric(pb.game_id, errors="coerce").notna() & pd.to_numeric(pb.team_id, errors="coerce").notna() & pd.to_numeric(pb.athlete_id, errors="coerce").notna()].copy()
    cup = cup_ids(sport)                                  # the cup finals are not in the standings, so not in a team's splits either
    tb = tb[~tb.game_id.astype("int64").astype(str).isin(cup)].copy(); pb = pb[~pb.game_id.astype("int64").astype(str).isin(cup)].copy()
    T = pd.DataFrame({"gid": tb.game_id.astype("int64").astype(str), "team": tb.team_id.astype("int64").astype(str),
                      "opp": tb.opponent_team_id.astype("int64").astype(str), "date": pd.to_datetime(tb.game_date),
                      "home": tb.team_home_away.astype(str).eq("home")})
    for c, k in (("team_score", "pts"), ("field_goals_made", "fgm"), ("field_goals_attempted", "fga"), ("three_point_field_goals_made", "tpm"),
                 ("three_point_field_goals_attempted", "tpa"), ("free_throws_made", "ftm"), ("free_throws_attempted", "fta"),
                 ("offensive_rebounds", "orb"), ("defensive_rebounds", "drb"), ("total_turnovers", "tov"), ("points_in_paint", "paint"),
                 ("fast_break_points", "fb"), ("turnover_points", "ptov"), ("largest_lead", "lead"), ("fouls", "pf"), ("assists", "ast"),
                 ("steals", "stl"), ("blocks", "blk")):
        T[k] = _n(tb, c).values
    if "total_turnovers" not in tb.columns: T["tov"] = _n(tb, "turnovers").values
    # ESPN's "turnover points" are the points a team GAVE UP off its own turnovers in every season checked (2016-2027: they follow its own
    # turnovers, r = 0.7, and not its opponents', r = 0.0). Here ptov means points a team SCORED off the other side's, so the two are swapped,
    # but only while the data still says so.
    if len(T) >= 60 and T.ptov.abs().sum() > 0:
        q = T[["gid", "team", "tov", "ptov"]].merge(T[["gid", "team", "tov", "ptov"]], on="gid", suffixes=("", "_o")); q = q[q.team != q.team_o]
        if q.ptov.corr(q.tov) > q.ptov.corr(q.tov_o):
            m_ = q.drop_duplicates(["gid", "team"]).set_index(["gid", "team"]).ptov_o
            T["ptov"] = [m_.get(k, 0.0) for k in zip(T.gid, T.team)]
    O = T.drop(columns=["opp", "date", "home"]).rename(columns=lambda c: c if c == "gid" else "o_" + c)
    T = T.merge(O, on="gid"); T = T[T.team != T.o_team].drop(columns=["o_team"])
    T = T[(T.pts > 0) & (T.o_pts > 0) & (T.fga > 0)].drop_duplicates(["gid", "team"])
    T["m"] = T.pts - T.o_pts
    T["poss"] = 0.5 * ((T.fga - T.orb + T.tov + 0.44 * T.fta) + (T.o_fga - T.o_orb + T.o_tov + 0.44 * T.o_fta))
    P = pd.DataFrame({"gid": pb.game_id.astype("int64").astype(str), "team": pb.team_id.astype("int64").astype(str),
                      "pid": pb.athlete_id.astype("int64").astype(str), "name": pb.athlete_display_name.astype(str),
                      "date": pd.to_datetime(pb.game_date), "starter": pb.starter.fillna(False).astype(bool),
                      "dnp": pb.did_not_play.fillna(False).astype(bool),
                      "reason": pb["reason"].fillna("").astype(str) if "reason" in pb.columns else ""})
    for c, k in (("minutes", "min"), ("points", "pts"), ("field_goals_made", "fgm"), ("field_goals_attempted", "fga"),
                 ("three_point_field_goals_made", "tpm"), ("three_point_field_goals_attempted", "tpa"), ("free_throws_made", "ftm"),
                 ("free_throws_attempted", "fta"), ("offensive_rebounds", "orb"), ("defensive_rebounds", "drb"), ("assists", "ast"),
                 ("steals", "stl"), ("blocks", "blk"), ("turnovers", "tov"), ("fouls", "pf")):
        P[k] = _n(pb, c).values
    P["pm"] = pd.to_numeric(pb["plus_minus"].astype(str).str.replace("+", "", regex=False), errors="coerce").values if "plus_minus" in pb.columns else np.nan
    P["played"] = (~P.dnp) & (P["min"] > 0)
    P = P[P.gid.isin(set(T.gid))]
    tm = P[P.played].groupby(["gid", "team"])["min"].sum().div(5).rename("tmin").reset_index()   # team minutes (overtime included)
    T = T.merge(tm, on=["gid", "team"], how="left")
    return T.sort_values("date").reset_index(drop=True), P.sort_values("date").reset_index(drop=True)


def factors(g):
    """team ratings and the four factors (both ends) from a set of team-game rows"""
    s = g.sum(numeric_only=True); n = len(g)
    if n == 0 or s.poss <= 0: return None
    poss = s.poss
    r = {"g": n, "w": int((g.m > 0).sum()), "l": int((g.m < 0).sum()), "m": s.m / n, "pace": poss / n,
         "ortg": 100 * s.pts / poss, "drtg": 100 * s.o_pts / poss,
         "efg": (s.fgm + .5 * s.tpm) / s.fga, "tov": s.tov / poss, "orb": s.orb / max(s.orb + s.o_drb, 1), "ftr": s.ftm / s.fga,
         "o_efg": (s.o_fgm + .5 * s.o_tpm) / s.o_fga, "o_tov": s.o_tov / poss, "drb": s.drb / max(s.drb + s.o_orb, 1), "o_ftr": s.o_ftm / s.o_fga,
         "tp": s.tpm / s.tpa if s.tpa else float("nan"), "o_tp": s.o_tpm / s.o_tpa if s.o_tpa else float("nan"),
         "two": (s.fgm - s.tpm) / max(s.fga - s.tpa, 1), "o_two": (s.o_fgm - s.o_tpm) / max(s.o_fga - s.o_tpa, 1),
         "tpar": s.tpa / s.fga, "o_tpar": s.o_tpa / s.o_fga, "tpa_g": s.tpa / n, "o_tpa_g": s.o_tpa / n,
         "fga100": 100 * s.fga / poss, "o_fga100": 100 * s.o_fga / poss, "miss100": 100 * (s.fga - s.fgm) / poss, "o_miss100": 100 * (s.o_fga - s.o_fgm) / poss,
         "paint": (s.paint - s.o_paint) / n, "paint_f": s.paint / n, "paint_a": s.o_paint / n, "blk_g": s.blk / n, "o_blk_g": s.o_blk / n, "stl_g": s.stl / n, "fb": (s.fb - s.o_fb) / n, "ptov": (s.ptov - s.o_ptov) / n, "fta_d": (s.fta - s.o_fta) / n,
         "ppp": s.pts / poss, "o_ppp": s.o_pts / poss,
         "fta_g": s.fta / n, "o_fta_g": s.o_fta / n, "ftm_g": s.ftm / n, "o_ftm_g": s.o_ftm / n, "pf_g": s.pf / n, "o_pf_g": s.o_pf / n,
         "ftp": s.ftm / s.fta if s.fta else float("nan"), "o_ftp": s.o_ftm / s.o_fta if s.o_fta else float("nan")}
    r["net"] = r["ortg"] - r["drtg"]
    return r


def league(T, teams):
    """league averages (over the teams BFS rates) and each team's numbers"""
    TT = T[T.team.isin(teams)]
    L = factors(TT)
    per = {t: factors(g) for t, g in TT.groupby("team")}
    return L, {t: v for t, v in per.items() if v}


def points(f, L):
    """the four factors on each end in points per 100 possessions against the league average (positive = helps the team).
    The defensive four are measured against the league's defensive averages (in college, opponents include non-Division I
    teams, so the average opponent's numbers differ from the average team's)."""
    ppp, oppp = L["ppp"], L["o_ppp"]
    return {"Shooting (eFG%)": (f["efg"] - L["efg"]) * 2 * f["fga100"],
            "Turnovers": -(f["tov"] - L["tov"]) * 100 * ppp,
            "Offensive rebounds": (f["orb"] - L["orb"]) * f["miss100"] * ppp,
            "Free throws": (f["ftr"] - L["ftr"]) * f["fga100"],
            "Shot defense (opp eFG%)": -(f["o_efg"] - L["o_efg"]) * 2 * f["o_fga100"],
            "Forcing turnovers": (f["o_tov"] - L["o_tov"]) * 100 * oppp,
            "Defensive rebounds": (f["drb"] - L["drb"]) * f["o_miss100"] * oppp,
            "Fouling (opp FT rate)": -(f["o_ftr"] - L["o_ftr"]) * f["o_fga100"]}


def rank(per, t, key, high=True):
    vals = sorted((v[key] for v in per.values() if v.get(key) is not None and not (isinstance(v[key], float) and math.isnan(v[key]))), reverse=high)
    x = per[t][key]
    return 1 + sum(1 for v in vals if (v > x if high else v < x)), len(vals)


def players(T, P, t, sport, gids=None):
    """per-player season lines for one team (optionally over some of its games): minutes, points, TS%, USG%, on/off"""
    per = PERIOD[sport]
    tg = T[(T.team == t) & (T.gid.isin(gids) if gids is not None else True)]
    pp = P[(P.team == t) & P.played & P.gid.isin(set(tg.gid))]
    if not len(pp): return pd.DataFrame()
    tsum = tg.set_index("gid")
    out = []
    for pid, g in pp.groupby("pid"):
        tgs = tsum.loc[g.gid]
        mn = g["min"].sum(); n = len(g)
        tu = (tgs.fga + .44 * tgs.fta + tgs.tov).sum(); tmin = tgs.tmin.sum()
        use = (g.fga + .44 * g.fta + g.tov).sum()
        row = {"pid": pid, "name": g.name.iloc[-1], "g": n, "gs": int(g.starter.sum()), "mpg": mn / n, "ppg": g.pts.sum() / n,
               "rpg": (g.orb + g.drb).sum() / n, "apg": g.ast.sum() / n, "spg": g.stl.sum() / n, "bpg": g.blk.sum() / n, "tpg": g.tov.sum() / n,
               "fga_g": g.fga.sum() / n, "fta_g": g.fta.sum() / n, "tsa_g": (g.fga.sum() + .44 * g.fta.sum()) / n, "tpm_g": g.tpm.sum() / n,
               "ts": g.pts.sum() / (2 * (g.fga.sum() + .44 * g.fta.sum())) if g.fga.sum() + g.fta.sum() > 0 else float("nan"),
               "usg": 100 * use * tmin / (mn * tu) if mn > 0 and tu > 0 else float("nan"),   # tmin is team minutes (player-minutes / 5)
               "ast_sh": g.ast.sum() / max(tgs.ast.sum(), 1), "reb_sh": (g.orb + g.drb).sum() / max((tgs.orb + tgs.drb).sum(), 1),
               "blk_sh": g.blk.sum() / max(tgs.blk.sum(), 1), "pts_sh": g.pts.sum() / max(tgs.pts.sum(), 1)}
        if g.pm.notna().any():
            on_m = g.pm.sum(); on_min = mn
            off_m = tgs.m.sum() - on_m; off_min = max(tgs.tmin.sum() - mn, 0)
            row["on"] = per * on_m / on_min if on_min > 0 else float("nan")
            row["off"] = per * off_m / off_min if off_min >= 20 else float("nan")
            row["onoff"] = row["on"] - row["off"] if not math.isnan(row["off"]) else float("nan")
            row["off_min"] = off_min
        out.append(row)
    return pd.DataFrame(out).sort_values("mpg", ascending=False).reset_index(drop=True)


def games_of(T, t):
    return T[T.team == t].sort_values("date").reset_index(drop=True)


def absences(T, P, t, sport, now_date):
    """regulars who are missing now (out the team's last 3+ games) or just came back (missed 4+ in a row, back for 2+);
    each: (pid, name, kind 'out'|'back', games before, games missed, games since back, first missed date, reason text)"""
    G = games_of(T, t)
    if len(G) < 9: return []
    gl = list(G.gid); pos = {g: i for i, g in enumerate(gl)}
    pp = P[P.team == t]
    out = []
    for pid, g in pp.groupby("pid"):
        played = set(g[g.played].gid)
        seq = [gid in played for gid in gl]
        if sum(seq) < 6: continue
        mpg = g[g.played]["min"].mean()
        if mpg < ROT[sport]: continue
        # a player who now plays for another team was traded or released, not hurt
        later = P[(P.pid == pid) & P.played & (P.team != t)]
        if len(later) and later.date.max() >= g[g.played].date.max(): continue
        first = seq.index(True)
        # trailing absence
        k = 0
        for v in reversed(seq):
            if v: break
            k += 1
        if k >= 3 and k <= 25:
            before = seq[first:len(seq) - k]
            if sum(before) >= 6 and sum(before[-5:]) >= 3:
                gm = gl[len(seq) - k]
                rs = g[(g.gid.isin(gl[len(seq) - k:])) & g.dnp].reason
                out.append((pid, g.name.iloc[-1], "out", sum(before), k, 0, G.date.iloc[len(seq) - k], next((r for r in rs if r and "COACH" not in r.upper()), "")))
                continue
        # back from an absence: played the last s >= 2 games, missed j >= 4 just before that
        s_ = 0
        for v in reversed(seq):
            if not v: break
            s_ += 1
        if 2 <= s_ <= 8:
            j = 0
            for v in reversed(seq[:len(seq) - s_]):
                if v: break
                j += 1
            before = seq[first:len(seq) - s_ - j]
            if j >= 4 and sum(before) >= 6:
                st = len(seq) - s_ - j
                rs = g[(g.gid.isin(gl[st:st + j])) & g.dnp].reason
                out.append((pid, g.name.iloc[-1], "back", sum(before), j, s_, G.date.iloc[st], next((r for r in rs if r and "COACH" not in r.upper()), "")))
    return out


def lineups(P, t):
    """starting fives: how many different ones, and how often the most common one started"""
    st = P[(P.team == t) & P.starter & P.played].groupby("gid").pid.apply(lambda s: tuple(sorted(s)))
    st = st[st.apply(len) == 5]
    if not len(st): return 0, 0, 0
    vc = st.value_counts()
    return len(vc), int(vc.iloc[0]), len(st)


def games_lost(T, P, t, sport):
    """games missed by regulars this season (only games after their first appearance; traded players left out)"""
    G = games_of(T, t); gl = list(G.gid)
    pp = P[(P.team == t) & P.played]
    out = []
    for pid, g in pp.groupby("pid"):
        if g["min"].mean() < ROT[sport] - 2 or len(g) < 4: continue
        later = P[(P.pid == pid) & P.played & (P.team != t)]
        if len(later): continue
        first = min(gl.index(x) for x in g.gid if x in gl)
        missed = len(gl) - first - len(g)
        if missed > 0: out.append((g.name.iloc[-1], missed, g["min"].mean(), g.pts.mean()))
    return sorted(out, key=lambda r: -r[1] * r[2])
