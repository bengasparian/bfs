"""Builds the hockey player numbers for past seasons and fits the shot-quality model (see sports/players_nhl.py).
    python research/players_nhl.py xg <folder>            fits xG on 2018-2021, checks it on 2022-2026
    python research/players_nhl.py season <folder> YYYY   one season's skaters and goalies
Files in <folder>: nhl_pbpl_YYYY, nhl_shifts_YYYY, nhl_sk_YYYY, nhl_go_YYYY (.parquet)"""
import sys, json, os, time
import numpy as np, pandas as pd
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from sports import players_nhl as N
MJ = os.path.join(os.path.dirname(os.path.abspath(N.__file__)), "players_model.json")
M = json.load(open(MJ)) if os.path.exists(MJ) else {}
rd = lambda k, y: pd.read_parquet(f"{sys.argv[2]}/nhl_{k}_{y}.parquet")
if sys.argv[1] == "xg":
    from sklearn.linear_model import LogisticRegression
    from sklearn.metrics import log_loss, roc_auc_score
    tr = pd.concat([N.shots(rd("pbpl", y)) for y in range(2018, 2022)]); X = N.xg_x(tr)
    f = LogisticRegression(alpha=.02, fit_intercept=False, max_iter=2000).fit(X, tr.goal); co = f.coef_[0]
    for y in range(2022, 2027):
        t = N.shots(rd("pbpl", y)); p = N.xg(t, co); print(y, "goals", int(t.goal.sum()), "expected", round(p.sum()), "AUC", round(roc_auc_score(t.goal, p), 4), "log loss", round(log_loss(t.goal, p), 4), "vs flat", round(log_loss(t.goal, np.full(len(t), t.goal.mean())), 4))
    M["nhl_xg"] = [round(float(c), 5) for c in co]; json.dump(M, open(MJ, "w"), indent=1)
else:
    y = int(sys.argv[3]); t0 = time.time(); k, g = N.season(rd("pbpl", y), rd("shifts", y), rd("sk", y), rd("go", y), M["nhl_xg"])
    k.to_parquet(f"{sys.argv[2]}/pn_sk_{y}.parquet"); g.to_parquet(f"{sys.argv[2]}/pn_go_{y}.parquet"); print(y, len(k), len(g), round(time.time() - t0), "s")
