"""Do BFS's "80% ranges" for final win totals really hold 80% of the time? (With fixed ratings: no.)

At 30%, 50% and 70% of every past season, the rest of the schedule is simulated from ratings built on earlier games only,
and the real final totals are compared with the simulated 10th-90th percentile range. sd = how much each team's strength
is allowed to differ from its rating in a simulated season. Share of teams inside the range (all three points together):
  sport  fixed ratings   chosen sd -> share
  NBA    64.7%           2.1 points -> 80%      NHL   71.7%   0.28 goals -> 80%     MLB   70.9%   0.26 runs -> 80%
  NFL    72.0%           3.5 points -> 78%      WNBA  67.1%   3.5 points -> 80%     big-five soccer (points) 72%  0.28 goals -> 80%
College ranges aren't published as projections; their values are scaled from the pro leagues.
    BFS_HIST=<schedules folder> python research/bt_ranges.py nba nhl mlb nfl wnba
"""
import os, sys, json
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import bt_power as BP
from sports.model import elo, elo_at, PARAMS as P
SDS = {"nba": [0, 1.5, 2.1, 2.5], "nhl": [0, .2, .28, .35], "nfl": [0, 2.5, 3.5, 4.5], "mlb": [0, .2, .26, .35], "wnba": [0, 2.5, 3.5, 4.5]}


def run(sport, N=1500):
    rng = np.random.default_rng(1); g = BP.load(sport); g = g[g.season >= (2008 if sport == "nfl" else 2013)].reset_index(drop=True)
    E, co, s_ = P[sport]["elo"], P[sport]["coef"], P[sport]["bfs"]["scale"]; teams = sorted(set(g.home) | set(g.away)); inside = {}
    _, _, H, _ = elo(g, E["K"], E["home"], E["revert"], E["mov"])
    for s in sorted(set(g.season))[1:]:
        if s in (2020, 2021) and sport in ("nba", "nhl", "mlb"): continue        # shortened seasons
        gs = g[(g.season == s) & ~g.post]; ts = sorted(set(gs.home) | set(gs.away)); ix = {t: i for i, t in enumerate(ts)}
        for fr in (.3, .5, .7):
            cut = gs.t.quantile(fr); R, hf = BP.fit(g, teams, cut, P[sport]["bfs"], season=s); Ed = elo_at(H, cut, gs.t.min(), E["revert"])
            pw = np.array([co[0] * R[t] + co[1] * (Ed.get(t, 1500) - 1500) / 25 for t in ts]); hp = co[0] * hf + co[1] * E["home"] / 25 + co[-1]
            fu = gs[gs.t >= cut]; h = fu.home.map(ix).to_numpy(); a = fu.away.map(ix).to_numpy(); m = fu.margin.to_numpy()
            act = np.zeros(len(ts)); np.add.at(act, h, (m > 0) + .5 * (m == 0)); np.add.at(act, a, (m < 0) + .5 * (m == 0))
            for sd in SDS[sport]:
                d = rng.normal(0, sd * s_, (N, len(ts))); z = pw[h] - pw[a] + np.where(fu.neutral.to_numpy(bool), 0, hp) + d[:, h] - d[:, a]
                U = rng.random(z.shape) < 1 / (1 + np.exp(-z)); W = np.zeros((N, len(ts))); np.add.at(W.T, h, U.T.astype(float)); np.add.at(W.T, a, (~U).T.astype(float))
                pit = (W < act).mean(0) + .5 * (W == act).mean(0); inside.setdefault(sd, []).extend((pit > .1) & (pit < .9))
    print(sport, {sd: round(float(np.mean(v)), 3) for sd, v in inside.items()}, len(inside[0]), "team-seasons x 3")


if __name__ == "__main__":
    for s in sys.argv[1:] or list(SDS): run(s)
