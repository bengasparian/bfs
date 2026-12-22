"""College football player rankings, checked against who the NFL drafted.

Two questions, answered on seasons 2019-2025 and the drafts that followed (nflverse's draft_picks file):
1. Does the strength of a player's team add anything to his own numbers? (TEAM: spreads of team strength added to his score)
2. How should positions be compared? A score counts as much as it has said about the draft at that position (`conf`: the numbers of a quarterback or receiver
   say more than a linebacker's), and the best 100 players get the mix of positions the first 32 picks had. Writes sports/players_model.json ["cfb_pos"].

    BFS_CACHE=folder python research/players_college_draft.py draft_picks.parquet
"""
import sys, os, json, numpy as np, pandas as pd, warnings; warnings.filterwarnings('ignore')
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from sports import pranks as Q, sources as S
from scipy.stats import spearmanr
Y = range(2019, 2026); TEAM = .5; REG = {'QB': 130, 'RB': 180, 'WR': 330, 'TE': 110, 'DL': 450, 'LB': 330, 'DB': 480}
def table(y):
    f = os.path.join(S.CACHE, f'pr1_ncaaf_{y}.parquet')
    if not os.path.exists(f): Q.cfb_table(y, False).to_parquet(f)
    return pd.read_parquet(f).assign(season=y)
D = pd.concat([table(y) for y in range(Y[0] - 1, Y[-1] + 1)], ignore_index=True); D['pid'] = D.pid.astype(str)
R = {y: S.sdv('cfb_ratings', f'cfb_ratings_{y}').assign(t=lambda r: r.team_id.astype(int).astype(str)).drop_duplicates('t').set_index('t').adj_net.astype(float) for y in Y}
P = pd.read_parquet(sys.argv[1]); P = P[(P.season > Y[0]) & (P.season <= Y[-1] + 1)].assign(k=lambda q: q.pfr_player_name.map(Q.nk)); A = []; conf = {}
for g, m in Q.MODEL['ncaaf'].items():
    B = []
    for y in Y:
        d = D[D.grp == g]; L = Q.level(d[d.season <= y], list(m['w']), y, m['dec'], m['reg']); c = d[d.season == y].set_index('pid').copy(); c['v'] = sum(L[k] * w for k, w in m['w'].items()); s = c.v.reindex(c.den.nlargest(REG[g]).index); c['z'] = (c.v - s.mean()) / s.std() * m['acc']
        c = c[c.den >= (13 if g == 'QB' else .5) * c.gp.max()]; c['tm'] = ((c.tid.map(R[y]) - R[y].mean()) / R[y].std()).fillna(-1); q = P[(P.season == y + 1) & P.category.isin(['DL', 'LB'] if g in ('DL', 'LB') else [g])].drop_duplicates('k').set_index('k')
        c['pick'] = c.nm.map(Q.nk).map(q['pick']); c['cap'] = np.where(c['pick'].notna(), np.exp(-c['pick'].fillna(300) / 80), 0); B.append(c.assign(y=y))
    a = pd.concat(B); n = 15 if g == 'QB' else 25; best = a.sort_values('cap', ascending=False).groupby('y').head(n).cap.sum(); res = []
    for k in (0, .25, .5, .75, 1):
        a['s'] = a.z + k * a.tm; dr = a[a['pick'].notna()]; res.append(f"{k}: {a.sort_values('s', ascending=False).groupby('y').head(n).cap.sum() / best:.2f}/{spearmanr(dr.s, -dr['pick'])[0]:.2f}")
    a['s'] = a.z + (0 if g == 'QB' else TEAM) * a.tm; dr = a[a['pick'].notna()]; conf[g] = round(float(spearmanr(dr.s, -dr['pick'])[0]), 3); a['s'] *= conf[g]; A.append(a.assign(grp=g)); print(f"{g}: {len(dr)} drafted; share of the draft value our best {n} found / order among the drafted, by weight of team strength:", '  '.join(res), flush=True)
A = pd.concat(A); top = P[P['pick'] <= 32].category.value_counts(); top = top[[g for g in REG]]; share = top / top.sum(); print('first 32 picks:', top.to_dict())
cut = {g: float(A[A.grp == g].s.nlargest(int(round(share[g] * 32 * len(Y)))).iloc[-1]) for g in REG}; c0 = np.mean(list(cut.values())); lev = {g: round(c0 - v, 3) for g, v in cut.items()}; print('position weights', lev, 'confidence', conf)
F = os.path.join(Q.HERE, 'players_model.json'); M = json.load(open(F)); M['cfb_pos'] = {g: [conf[g], lev[g]] for g in lev}; json.dump(M, open(F, 'w'), separators=(',', ':'))
