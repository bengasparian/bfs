"""College football: does the same player put up more or fewer numbers on a stronger team? Measured on players who changed
schools (2018-2026): the change in production per game (per play for quarterbacks) against the change in team strength (adjusted net
expected points per play). Defenders and receivers put up fewer on a stronger team, so the player ratings credit them for it.
The defender effects are pulled halfway toward each other because each one alone is noisy.
    BFS_CACHE=<folder> python research/players_cfb_moves.py      (needs the fit_ncaaf_YYYY tables players_fit.py leaves there;
    build them with the team-level terms in sports/pranks.py cfb_table set to 0)"""
import os, sys
import numpy as np, pandas as pd
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")); from sports import sources as S
Y = range(2018, 2027); D = pd.concat([pd.read_parquet(f"{S.CACHE}/fit_ncaaf_{y}.parquet") for y in Y])
R = {y: S.sdv("cfb_ratings", f"cfb_ratings_{y}", refresh=False).assign(t=lambda x: x.team_id.astype(int).astype(str)).drop_duplicates("t").set_index("t").adj_net for y in Y}
D["net"] = [R[y].get(t, np.nan) for y, t in zip(D.season, D.tid)]
for g, v, mn in (("DL", "dv", 7), ("LB", "dv", 7), ("DB", "dv", 7), ("QB", "ea", 150), ("WR", "ea", 7), ("RB", "ea", 7), ("TE", "ea", 7)):
    a = D[(D.grp == g) & (D.den >= mn)].assign(v=lambda x: x[v] / x.den); m = a.merge(a.assign(season=a.season + 1), on=["pid", "season"], suffixes=("", "l")); m = m[m.tid != m.tidl].dropna(subset=["net", "netl"])
    x, y = m.net - m.netl, m.v - m.vl; b = np.polyfit(x, y, 1); se = np.sqrt(((y - np.polyval(b, x)) ** 2).sum() / (len(m) - 2) / ((x - x.mean()) ** 2).sum())
    print(f"{g}: {len(m)} movers, change per unit of team strength {b[0]:.2f} (standard error {se:.2f})")
