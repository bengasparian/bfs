"""NFL player rankings, checked against what teams paid the same players next.

Every veteran contract signed from 2020 to 2026 (nflverse's copy of Over The Cap) is matched to how the player had played up to then. A mix of his own
stats per game, his share of the unit's snaps (what his coaches think) and how good the unit was with him on the field is fitted to the pay (as a
share of the salary cap, age accounted for), and scored on signing years it was not fitted on. Writes sports/players_model.json ["nfl_pay"].

Then the same with what a player does that his own numbers don't show (sports/impact.py: how much better his team's passes and runs go with him on the field, his own
numbers and his teammates' taken out) and, for quarterbacks, his decisions (throws a defender should have caught, sacks that were his own fault, FTN's charting since
2022): ["nfl_pay2"], what the site uses. ["nfl_pay"] stays as the starting point the hidden part is measured from.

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
grp = D.drop_duplicates('pid', keep='last').set_index('pid').grp; live = A[A.is_active & (A.year_signed >= Y1 - 3)].sort_values('year_signed').drop_duplicates('gsis_id', keep='last'); out = {}; out2 = {}; test = {}
Q.MODEL['nfl_pay'] = MJ['nfl_pay']


def side(t): N = np.column_stack([np.ones(len(t)), t.age - 28, (t.age - 28) ** 2]); return np.eye(len(t)) - N @ np.linalg.pinv(N)
def fit(t, F, l):
    mu, sd = t[F].mean(), t[F].std().replace(0, 1); H = side(t); X = H @ ((t[F] - mu) / sd).values; return mu, sd, nnls(np.vstack([X, np.eye(len(F)) * l ** .5]), np.r_[H @ t.lp.values, np.zeros(len(F))])[0]
def score(t, F, k): H = side(t); return spearmanr(H @ (((t[F] - k[0]) / k[1]).values @ k[2]), H @ t.lp.values)[0]
def table(g, imp=None):
    R = []
    for y in range(Y0, Y1 + 1):
        r = Q.nfl_features(D, g, y, M[g]); r['pay'] = C[C.year_signed == y + 1].set_index('gsis_id').apy_cap_pct; r = r[r.pay.notna() & (r.shd >= (.3 if g == 'QB' else .4))]; r['y'] = y
        if imp: q = imp[y]; r['ip'], r['ir'] = (q[c].reindex(r.index).fillna(0.) for c in ('ip', 'ir'))
        R.append(r.assign(age=y + 1 - pd.Series(r.index, r.index).map(age_of)))
    d = pd.concat(R); d['lp'] = np.log(d.pay); d['age'] = d.age.fillna(28)
    for c in ('iw', 'fs'):
        if c in d: d.loc[d.y < 2022, c] = d.loc[d.y >= 2022, c].mean()      # before the charting starts everybody counts as average
    return d
def pack(k, r, lev): return {'mu': [round(float(x), 5) for x in k[0]], 'sd': [round(float(x), 5) for x in k[1]], 'b': [round(float(x), 4) for x in k[2]], 'r': round(float(r), 3), 'lev': round(lev, 3)}


yrs = range(Y0, Y1 + 1); by_year = lambda d, F, l=RIDGE: np.array([score(d[d.y == y], F, fit(d[d.y != y], F, l)) for y in yrs])
for g in Q.NFL_STATS:
    d = table(g); F = Q.nfl_columns(g); lev = float(np.log(live[live.gsis_id.map(grp) == g].apy_cap_pct.nlargest(Q.NFL_REG[g])).mean()); out[g] = pack(fit(d, F, RIDGE), by_year(d, F).mean(), lev)
Q.MODEL['nfl_pay'] = out; IMP = {y: Q.nfl_impact(D[D.season <= y], P, y, now=False)[0] for y in yrs}
for g in Q.NFL_STATS:
    d = table(g, IMP); F = Q.nfl_columns(g); F2 = F + Q.nfl_hidden(g); a, b = by_year(d, F), by_year(d, F2); old = by_year(d, ['v'], 0).mean(); yes = b.mean() > a.mean() and (b > a + 1e-9).sum() >= 4; k = fit(d, F2 if yes else F, RIDGE); out2[g] = {**pack(k, max(b.mean(), a.mean()), out[g]['lev']), 'hid': int(yes)}; b = b if yes else a
    test[g] = {'r': round(float(b.mean()), 3), 'last': round(float(old), 3), 'stats': round(float(a.mean()), 3), 'years': int((b > a + 1e-9).sum()) if yes else 0, 'n': len(d), 'seasons': [Y0 + 1, Y1 + 1]}; print(g, test[g], dict(zip(F2, [round(float(x), 2) for x in k[2]])), flush=True)
    if g == 'QB':
        h = d[d.y >= 2022]; one = lambda F: np.array([score(h[h.y == y], F, fit(h[h.y != y], F, RIDGE)) for y in range(2022, Y1 + 1)])
        print('   quarterbacks since 2022, when the charting starts:', {n: one(F + c).round(3).tolist() for n, c in (('own numbers', []), ('+ impact', ['ip', 'ir']), ('+ decisions', ['iw', 'fs']), ('+ both', ['ip', 'ir', 'iw', 'fs']))})
m = np.mean([v['lev'] for v in out.values()])
for o in (out, out2):
    for v in o.values(): v['lev'] = round(v['lev'] - float(m), 3)
MJ['nfl_pay'] = out; MJ['nfl_pay2'] = out2; MJ['tests']['nfl'] = {'kind': 'pay', 'pos': {**test, 'K': MJ['tests']['nfl']['pos']['K']}}; json.dump(MJ, open(F0, 'w'), separators=(',', ':'))
