"""NFL player rankings, checked against what teams paid the same players next.

Every veteran contract signed from 2020 to 2026 (nflverse's copy of Over The Cap) is matched to how the player had played up to then. A mix of his own
stats per game, his share of the unit's snaps (what his coaches think) and how good the unit was with him on the field is fitted to the pay (as a
share of the salary cap, age accounted for), and scored on signing years it was not fitted on. Writes sports/players_model.json ["nfl_pay"].

    python research/players_nfl_pay.py contracts.parquet
"""
import sys, os, json, numpy as np, pandas as pd, warnings; warnings.filterwarnings('ignore')
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from sports import pranks as Q
from scipy.optimize import nnls
from scipy.stats import spearmanr
F0 = os.path.join(Q.HERE, 'players_model.json'); MJ = json.load(open(F0)); M = MJ['nfl']; Y0, Y1 = 2019, 2025; RIDGE = 15
P = Q.nfl_people(False); T = Q.nfl_table(P); D = pd.concat([T(y, False).assign(season=y) for y in range(Y0 - 1, Y1 + 2)], ignore_index=True)
D['pid'] = D.pid.astype(str); D['grp'] = D.pid.map(P.grp).fillna(D.grp); by = pd.to_datetime(D.pid.map(P.birth_date), errors='coerce').dt.year; age_of = dict(zip(D.pid, by))
A = pd.read_parquet(sys.argv[1], columns=['year_signed', 'apy_cap_pct', 'gsis_id', 'draft_year', 'is_active']); A = A[A.gsis_id.notna() & (A.apy_cap_pct > 0)]
C = A[(A.year_signed > Y0) & ((A.year_signed - A.draft_year.fillna(A.year_signed - 5)) >= 3)].sort_values('apy_cap_pct').drop_duplicates(['gsis_id', 'year_signed'], keep='last')
grp = D.drop_duplicates('pid', keep='last').set_index('pid').grp; live = A[A.is_active & (A.year_signed >= Y1 - 3)].sort_values('year_signed').drop_duplicates('gsis_id', keep='last'); out = {}; test = {}
for g, cs in Q.NFL_STATS.items():
    R = []
    for y in range(Y0, Y1 + 1):
        r = Q.nfl_features(D, g, y, M[g]); r['pay'] = C[C.year_signed == y + 1].set_index('gsis_id').apy_cap_pct; r = r[r.pay.notna() & (r.shd >= (.3 if g == 'QB' else .4))]; r['y'] = y; R.append(r.assign(age=y + 1 - pd.Series(r.index, r.index).map(age_of)))
    d = pd.concat(R); d['lp'] = np.log(d.pay); d['age'] = d.age.fillna(28); F = Q.nfl_columns(g)
    side = lambda t: (lambda N: np.eye(len(t)) - N @ np.linalg.pinv(N))(np.column_stack([np.ones(len(t)), t.age - 28, (t.age - 28) ** 2]))
    def fit(t, F, l):
        mu, sd = t[F].mean(), t[F].std().replace(0, 1); H = side(t); X = H @ ((t[F] - mu) / sd).values; return mu, sd, nnls(np.vstack([X, np.eye(len(F)) * l ** .5]), np.r_[H @ t.lp.values, np.zeros(len(F))])[0]
    def score(t, F, k): H = side(t); return spearmanr(H @ (((t[F] - k[0]) / k[1]).values @ k[2]), H @ t.lp.values)[0]
    new = np.mean([score(d[d.y == y], F, fit(d[d.y != y], F, RIDGE)) for y in range(Y0, Y1 + 1)]); old = np.mean([score(d[d.y == y], ['v'], fit(d[d.y != y], ['v'], 0)) for y in range(Y0, Y1 + 1)])
    mu, sd, b = fit(d, F, RIDGE); n = Q.NFL_REG[g]; lev = float(np.log(live[live.gsis_id.map(grp) == g].apy_cap_pct.nlargest(n)).mean())
    out[g] = {'mu': [round(float(x), 5) for x in mu], 'sd': [round(float(x), 5) for x in sd], 'b': [round(float(x), 4) for x in b], 'r': round(float(new), 3), 'lev': round(lev, 3)}; test[g] = {'r': round(float(new), 3), 'last': round(float(old), 3), 'n': len(d), 'seasons': [Y0 + 1, Y1 + 1]}; print(g, test[g], dict(zip(F, np.round(b, 2))), flush=True)
m = np.mean([v['lev'] for v in out.values()])
for v in out.values(): v['lev'] = round(v['lev'] - float(m), 3)
MJ['nfl_pay'] = out; MJ['tests']['nfl'] = {'kind': 'pay', 'pos': {**test, 'K': MJ['tests']['nfl']['pos']['K']}}; json.dump(MJ, open(F0, 'w'), separators=(',', ':'))
