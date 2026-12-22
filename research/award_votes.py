"""Builds sports/award_votes.json: how past award votes finished, best first, as {sport: {award: {season: [[name, share of the votes], ...]}}}.
python -I research/award_votes.py <nfl-mvp-model> <bball-reference-datasets> <Lahman> <nhl-betting-lab>   (paths to checkouts of the public repositories
jjrawci/NFL-mvp-model, sumitrodatta/bball-reference-datasets, cdalzell/Lahman and cooperross399/nhl-betting-lab, which carry the published vote counts)"""
import sys, os, json, csv, io
import pandas as pd, pyreadr
A, B, L, N = sys.argv[1:5]; V = {}


def put(sp, k, y, rows):
    t = sum(v for _, v in rows); rows = sorted([(n, v) for n, v in rows if v > 0], key=lambda r: -r[1])
    if rows: V.setdefault(sp, {}).setdefault(k, {})[str(y)] = [[n, round(v / t, 4)] for n, v in rows[:12]]


for y in range(1999, 2026):
    d = pd.read_excel(f"{A}/data/raw/mvp_votes/mvp_votes_{y}.xlsx", header=None); r = list(csv.reader(io.StringIO("\n".join(d.iloc[1:, 0].astype(str))))); h = r[0]
    n = h.index("Player"); v = h.index("Vote Pts") if "Vote Pts" in h else h.index("Votes"); put("nfl", "mvp", y, [(x[n].strip("*+ "), float(x[v] or 0)) for x in r[1:] if len(x) > v])
s = pd.read_csv(f"{B}/Data/Player Award Shares.csv")
for (a, y), g in s[s.pts_won.notna() & (s.season >= 2002)].groupby(["award", "season"]):
    k = {"nba mvp": "mvp", "nba dpoy": "dpoy", "nba roy": "roy", "nba smoy": "smoy", "nba mip": "mip"}.get(a)
    if k: put("nba", k, y, list(zip(g.player, g.pts_won.astype(float))))
rd = lambda f: next(iter(pyreadr.read_r(f"{L}/data/{f}.RData").values())); p = rd("People").set_index("playerID"); m = rd("AwardsSharePlayers"); m = m[m.yearID >= 2016]
for (a, y, l), g in m.groupby(["awardID", "yearID", "lgID"], observed=True):
    k = {"Most Valuable Player": "mvp", "Cy Young Award": "cy", "Rookie of the Year": "roy"}.get(a)
    if k: put("mlb", l.lower() + k, int(y), [(f"{p.nameFirst[i]} {p.nameLast[i]}", float(v)) for i, v in zip(g.playerID, g.pointsWon)])
h = pd.read_csv(f"{N}/data/season_sim/award_voting.csv")
for (a, y), g in h[h.award.isin(["hart", "norris", "vezina", "calder"])].groupby(["award", "season"]):
    put("nhl", a, int(str(y)[4:]), list(zip(g.player, g.votes.astype(float))))
json.dump(V, open("sports/award_votes.json", "w"), ensure_ascii=False, separators=(",", ":"))
H = json.load(open("sports/award_history.json")); import unicodedata, re
key = lambda n: re.sub(r"[^a-z]", "", re.sub(r"\b(jr|sr|ii|iii|iv)\b\.?", "", unicodedata.normalize("NFKD", n).encode("ascii", "ignore").decode().lower()))
for sp in V:                                                                   # the top of each vote must be the winner BFS already has
    for k in V[sp]:
        bad = [(y, r[0][0], H[sp][k].get(y)) for y, r in V[sp][k].items() if y in H[sp].get(k, {}) and key(r[0][0]) not in {key(x) for x in ([H[sp][k][y]] if isinstance(H[sp][k][y], str) else H[sp][k][y])}]
        print(sp, k, len(V[sp][k]), min(V[sp][k]), max(V[sp][k]), "winner differs:", bad)
