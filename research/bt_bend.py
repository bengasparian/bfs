"""Are BFS's win chances the right size at every level? The bend in college basketball's odds (params.json "bend", used by sports/model.py).
The five bands of the 2022-2026 test (results_college_<sport>.json, each game rated only from games before it) show how often favorites
really won. A bend z -> k1 z + k3 z^3 is fitted to those bands, then judged on this season's games (data/<sport>.json), which it never saw.
  python research/bt_bend.py
2026-12-23, before it went in: college basketball 2,746 games, log loss 0.38440 -> 0.38262 (-0.00178 +- 0.00032), better below 80%, from 80 to
95% and above: kept. College football 916 games, 0.46016 -> 0.46088 (+0.00072 +- 0.00114, no gain): left out.
A data file built with the bend in it is unbent first, so the test can be repeated."""
import json, math
import numpy as np
from itertools import product
lg = lambda p: np.log(p / (1 - p)); sg = lambda x: 1 / (1 + np.exp(-x)); TOP = 2.94
def bent(l, b, c): x = np.clip(l, -TOP, TOP); return l + (b - 1) * x + c * x ** 3
def unbent(l, b, c):
    """the odds before the bend (solved by halving)"""
    lo, hi = l - 2, l + 2
    for _ in range(60): m = (lo + hi) / 2; up = bent(m, b, c) < l; lo = np.where(up, m, lo); hi = np.where(up, hi, m)
    return (lo + hi) / 2
if __name__ == "__main__":
    for sp in ("ncaam", "ncaaf"):
        T = np.array(json.load(open(f"research/results_college_{sp}.json"))["calibration"], float); n, p, q = T[:, 1], T[:, 2], T[:, 3]
        nll = lambda b, c: -(n * (q * np.log(sg(bent(lg(p), b, c))) + (1 - q) * np.log(1 - sg(bent(lg(p), b, c))))).sum()
        b, c = min(product(np.arange(.75, 1.1, .005), np.arange(-.02, .04, .001)), key=lambda k: nll(*k))
        D = json.load(open(f"data/{sp}.json", encoding="utf-8")); G = [g for g in D["games"] if g[6] is not None and g[4] != g[5]]
        l = lg(np.array([g[6] for g in G])); y = np.array([g[4] > g[5] for g in G], float)
        if D["model"].get("bend"): l = unbent(l, *D["model"]["bend"][:2])
        L = lambda z: -(y * np.log(sg(z)) + (1 - y) * np.log(1 - sg(z))); d = L(bent(l, b, c)) - L(l)
        print(f"{sp}: past bands miss by {((q - p) / np.sqrt(p * (1 - p) / n)).round(1).tolist()} standard errors; bend {b:.3f}, {c:.3f}; "
              f"this season n={len(G)} log loss {L(l).mean():.5f} -> {L(bent(l, b, c)).mean():.5f} ({d.mean():+.5f} +- {d.std() / math.sqrt(len(d)):.5f})")
