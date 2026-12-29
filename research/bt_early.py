"""Are college basketball win chances the right size before the leagues' own games start?

In every season tested, favorites BFS gave 60 to 70% in November and December won less often than that (59.1% with a line, 2018-2026) and
heavy favorites a little more often than it said. One more curve on the odds, z -> z (1 + a + b |z|), is fitted on the seasons before each
test season and scored on that season. The other sports were tested the same way and had no such pattern: a curve made most of them worse.
    BFS_CACHE=<folder> python research/bt_roster.py ncaam ; BFS_CACHE=<folder> BFS_LINES=<folder> python research/lines_bt.py ncaam      (the games)
    BFS_CACHE=<folder> python research/bt_early.py [save]          (prints the tables; save: puts the curves into sports/params.json)"""
import os, sys, json
import numpy as np, pandas as pd
from scipy.optimize import minimize
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, "..")); sys.path.insert(0, HERE)
SAVE = "save" in sys.argv; sys.argv = ["lines_bt.py", "ncaam"]
from sports import sources as S
from sports.games import T0
from sports.model import PARAMS, bend
from lines_bt import lr, strong
P = PARAMS["ncaam"]
ll = lambda z, y: np.logaddexp(0, -(2 * np.asarray(y) - 1) * np.asarray(z)).mean()
curve = lambda w, z: z * (1 + w[0] + w[1] * np.minimum(np.abs(z), 5.0))
fit = lambda g: minimize(lambda w: ll(curve(w, g.z), g.y), np.zeros(2), method="Nelder-Mead").x


def ready(G, z):
    G = G.copy(); G["z"] = z; G["y"] = (G.margin > 0).astype(float); G["fall"] = (T0 + pd.to_timedelta(G.t, "D")).dt.month.isin([11, 12]); return G


def table(nm, F):
    for s in sorted(F.season.unique())[2:]:
        g = F[F.season == s]; w = fit(F[F.season < s]); print(f"{nm} {s}: {len(g)} games, log loss {ll(g.z, g.y):.5f} -> {ll(curve(w, g.z), g.y):.5f}")
    w = [round(float(x), 3) for x in fit(F)]; p = 1 / (1 + np.exp(-F.z.abs())); m = (p >= .6) & (p < .7); print(nm, "all seasons:", w, f"| 60-70% favorites won {((F.z > 0) == (F.y > 0))[m].mean():.3f} of {m.sum()}"); return w


# without a line: the formula with the roster rating and its own curve
G = pd.read_pickle(os.path.join(S.CACHE, "bt_games_ncaam.pkl")); c = P["roster"]["coef"]
A = ready(G, [bend(v, P["bend"]) for v in G.X * c[0] + G.Xe * c[1] + G.s1 * c[2] + G.s2 * c[3] + G.a * c[4] + c[5] + P["roster"]["home_early"] * G.early]); w0 = table("no line, Nov-Dec", A[A.fall])
# with a line: each season's odds from weights fitted on the other seasons
c = list(P["lines"]["w"]); D = pd.read_pickle(os.path.join(S.CACHE, "lines_ncaam.pkl")); D = D[D.season >= P["lines"]["seasons"][0]].dropna(subset=c + ["Xm"]); X = D[c].to_numpy(float); y = (D.margin > 0).to_numpy(float); z = np.zeros(len(D)); pos = [i for i, k in enumerate(c) if k in ("X", "Xe", "a", "S")]
for s in D.season.unique(): m = (D.season == s).to_numpy(); z[m] = X[m] @ lr(X[~m], y[~m], pos=pos)
B = ready(D, z); wf = table("line, Nov-Dec", B[B.fall]); wr = table("line, Jan on", B[~B.fall])
# which picks are Strong Picks once the odds are the right size
q = np.where(B.fall, curve(wf, B.z), curve(wr, B.z)); st = strong(q, B.y.to_numpy(), B.season.to_numpy()); print("Strong Picks:", st, "| log loss, all games:", round(ll(B.z, B.y), 5), "->", round(ll(q, B.y), 5))
if SAVE:
    f = os.path.join(HERE, "..", "sports", "params.json"); Q = json.load(open(f)); Q["ncaam"]["fall"] = {"fall": w0}; Q["ncaam"]["lines"]["curve"] = {"fall": wf, "rest": wr, "test": "research/bt_early.py"}; Q["ncaam"]["lines"]["strong"] = st
    json.dump(Q, open(f, "w"), indent=1); print("saved")
