"""Record watch: which players are on pace for a record, or for the best season in decades (used by sports/stories_chase.py).

A stat's pace is his total per team game carried over a full schedule (for averages, the average itself). The past comes from
sports/records.json: the all-time single-season records (checked by hand, with who and when) and the best seasons in the files BFS has
(research/records.py writes it). Chance of getting there: leaders usually cool off a little, so the rest of his season is expected at `k`
times his pace so far, give or take `c` per game; both were measured on past leaders at the same point of the season, in records.json.
"""
import os, json, math

HERE = os.path.dirname(os.path.abspath(__file__)); F_ = os.path.join(HERE, "records.json")
REF = json.load(open(F_)) if os.path.exists(F_) else {}
# per league: column of sports/races.py's season table -> (name, unit in a sentence, who it is for, is it an average, decimals)
STAT = {
    "nfl": {"cy": ("receiving yards", "yards", ("WR", "TE", "RB"), 0, 0), "rec": ("receptions", "catches", ("WR", "TE", "RB"), 0, 0), "ctd": ("touchdown catches", "touchdown catches", ("WR", "TE", "RB"), 0, 0),
            "ry": ("rushing yards", "rushing yards", ("RB", "QB"), 0, 0), "rtd": ("rushing touchdowns", "rushing touchdowns", ("RB", "QB"), 0, 0), "scr": ("yards from scrimmage", "yards", ("RB", "WR", "TE"), 0, 0),
            "py": ("passing yards", "passing yards", ("QB",), 0, 0), "ptd": ("touchdown passes", "touchdown passes", ("QB",), 0, 0), "sk": ("sacks", "sacks", None, 0, 1)},
    "nba": {"pts": ("points per game", "points a game", None, 1, 1), "reb": ("rebounds per game", "rebounds a game", None, 1, 1), "ast": ("assists per game", "assists a game", None, 1, 1), "blk": ("blocks per game", "blocks a game", None, 1, 1), "stl": ("steals per game", "steals a game", None, 1, 1)},
    "nhl": {"pts": ("points", "points", ("C", "L", "R", "LW", "RW", "F", "W"), 0, 0), "g": ("goals", "goals", None, 0, 0), "a": ("assists", "assists", ("C", "L", "R", "LW", "RW", "F", "W"), 0, 0), "dpts": ("points by a defenseman", "points", ("D",), 0, 0)},
    "mlb": {"hr": ("home runs", "home runs", None, 0, 0), "rbi": ("runs batted in", "runs batted in", None, 0, 0), "pk": ("strikeouts by a pitcher", "strikeouts", None, 0, 0)}}
STAT["wnba"] = STAT["nba"]                      # college is left out: its game files miss some games, so "the most ever" can't be claimed
GAMES = {"nfl": 17, "nba": 82, "wnba": 44, "nhl": 84, "mlb": 162}


def col(sp, s): return "pts" if s == "dpts" else s


def eligible(sp, s, t):
    ps, avg = STAT[sp][s][2], STAT[sp][s][3]; x = t if ps is None else t[t.pos.isin(ps)]
    return x[x.gp >= .6 * x.tg] if avg else x[x.gp >= .5 * x.tg] if "gp" in x else x


def above(z): return .5 * math.erfc(z / math.sqrt(2))


def project(sp, s, now, gp, tg, full):
    """(pace, expected finish, spread of the finish) for a total (or an average) after tg of full team games"""
    k, c = (REF.get(sp, {}).get(s) or {}).get("fit") or (.95, .5); left = max(0, full - tg)
    if STAT[sp][s][3]:
        play = left * gp / max(1, tg); tot = gp + play; return now, (now * gp + k * now * play) / tot, c * now * math.sqrt(play) / tot if play else 0.0
    r = now / max(1, tg); return r * full, now + k * r * left, c * r * math.sqrt(left)


def chance(target, sp, s, now, gp, tg, full):
    """how likely he finishes past the target"""
    _, m, sd = project(sp, s, now, gp, tg, full)
    if not STAT[sp][s][3] and now > target: return 1.0
    if sd <= 0: return float(m > target)
    return above((target + (0 if STAT[sp][s][3] or STAT[sp][s][4] else .5) - m) / sd)
