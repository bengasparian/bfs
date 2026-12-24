"""League leaders with the league's own minimums, counted from the box scores.

ESPN's leader lists have no minimum: somebody who played six games can "lead" the NBA in steals. The NBA, the WNBA and college
basketball only rank a player who has played in 70% of his team's games (college: 75%); up to 2012-13 a big enough NBA total did as well. Shooting percentages need enough makes. All of it is scaled to the games played so far.
    boards("nba", 2027) -> {"stealsPerGame": [(player id, team id, abbreviation, position, name, value), ...], ...}
"""
import json, os
import pandas as pd
from . import sources as S

BOX = {"nba": ("espn_nba_player_boxscores", 82), "wnba": ("espn_wnba_player_boxscores", 44), "ncaam": ("espn_mens_college_basketball_player_boxscores", 31)}
SHARE = {"nba": .70, "wnba": .70, "ncaam": .75}
# season totals that qualified an NBA player by themselves until 2012-13 (the league's own numbers)
TOTAL = {"points": 1400, "rebounds": 800, "assists": 400, "steals": 125, "blocks": 100}
# makes needed over a full season: field goals, free throws, threes
MAKES = {"nba": (300, 125, 82), "wnba": (100, 50, 25), "ncaam": (155, 78, 78)}
PER_GAME = {"pointsPerGame": "points", "reboundsPerGame": "rebounds", "assistsPerGame": "assists", "stealsPerGame": "steals", "blocksPerGame": "blocks",
            "3PointsMadePerGame": "three_point_field_goals_made", "minutesPerGame": "minutes", "avgTurnovers": "turnovers"}
PERCENT = {"fieldGoalPercentage": ("field_goals_made", "field_goals_attempted", 0), "FreeThrowPct": ("free_throws_made", "free_throws_attempted", 1),
           "3PointPct": ("three_point_field_goals_made", "three_point_field_goals_attempted", 2)}
# the NBA Cup final counts for neither the standings nor a player's season
# games in a whole NBA season where it was not 1,230: the 2011-12 lockout, 2012-13 (one called off), 2019-20 and 2020-21
NBA_GAMES = {2004: 1189, 2012: 990, 2013: 1229, 2020: 1059, 2021: 1080}
CUP_DAY = {("nba", 2024): "2023-12-09", ("nba", 2025): "2024-12-17", ("nba", 2026): "2025-12-16"}


def cup_ids(sport):
    """this season's games the league leaves out of the standings (flagged 2 in data/<sport>.json)"""
    try: return {str(g[0]) for g in json.load(open(os.path.join(os.environ.get("BFS_OUT", "data"), f"{sport}.json"), encoding="utf-8"))["games"] if g[7] == 2}
    except Exception: return set()


def boards(sport, y, now=False, n=10, missing=None):
    """missing: how many of an NBA season's games the file may lack (some older ones miss a few, and then an average is a little off)"""
    rel, full = BOX[sport]; d = S.sdv(rel, f"player_box_{y}", refresh=now)
    if d is None: return {}
    num = lambda c: pd.to_numeric(d[c], errors="coerce").fillna(0.0)
    d = d[(d.season_type == 2) & pd.to_numeric(d.athlete_id, errors="coerce").notna() & pd.to_numeric(d.team_id, errors="coerce").notna()].copy()
    d["gid"] = d.game_id.astype("int64").astype(str); d["day"] = d.game_date.astype(str).str[:10]
    d = d[~d.gid.isin(cup_ids(sport)) & (d.day != CUP_DAY.get((sport, y), ""))]
    if d.empty: return {}
    cols = sorted(set(PER_GAME.values()) | {c for v in PERCENT.values() for c in v[:2]})
    for c in cols: d[c] = num(c)
    tg = d.groupby("team_id").gid.nunique(); real = tg[tg >= tg.max() * .4].index                  # all-star and exhibition teams out
    d = d[d.team_id.isin(real)]
    if missing is not None and d.gid.nunique() < NBA_GAMES.get(y, 1230) - missing: return {}
    p = d[d.minutes > 0].sort_values("day")
    a = p.groupby("athlete_id").agg(gp=("gid", "nunique"), n=("athlete_display_name", "last"), tid=("team_id", "last"), ab=("team_abbreviation", "last"),
                                    pos=("athlete_position_abbreviation", "last"), **{c: (c, "sum") for c in cols})
    a["tg"] = a.tid.map(tg); a["ok"] = a.gp >= SHARE[sport] * a.tg; out = {}
    row = lambda i, r, v: (str(int(float(i))), str(int(float(r.tid))), r.ab, r.pos, r.n, round(float(v), 4))
    def top(x, v): x = x.assign(v=v).sort_values("v", ascending=False).head(n); return [row(i, r, r.v) for i, r in x.iterrows()]
    for k, c in PER_GAME.items():
        ok = a.ok | (a[c] >= TOTAL[c] * a.tg / full) if sport == "nba" and y <= 2013 and c in TOTAL else a.ok
        x = a[ok]; out[k] = top(x, x[c] / x.gp)
    for k, (m, t, i) in PERCENT.items(): x = a[(a[m] >= (MAKES[sport][i] * a.tg / full).astype(int)) & (a[t] > 0) & (a.gp > 0)]; out[k] = top(x, 100 * x[m] / x[t])
    return out


if __name__ == "__main__":
    import sys
    for k, v in boards(sys.argv[1], int(sys.argv[2])).items(): print(k, [(r[4], round(r[5], 2)) for r in v[:4]])
