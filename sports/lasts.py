"""What carries over: how well a team's number in the first half of a season predicted its second half, over many finished seasons
(measured by research/what_lasts.py, saved in sports/lasts.json). The deep dives use these so "this part lasts" is a measurement."""
import json, os
import numpy as np

try: L = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "lasts.json")))
except Exception: L = {}


def r(sport, key): return ((L.get(sport) or {}).get("r") or {}).get(key)


def seasons(sport):
    q = L.get(sport) or {}
    return q.get("n")


def word(v):
    return ("carries over strongly" if v >= .65 else "mostly carries over" if v >= .5 else "partly carries over" if v >= .3 else "carries over a little" if v >= .15 else "barely carries over at all")


def f2(v): return f"{0 if abs(v) < .005 else v:.2f}"


def shuffle_p(x, y, n=4000, seed=7):
    """how often a gap in averages at least this big shows up when the same games are dealt at random into groups of the same sizes
    (a two-sided permutation test): small = hard to put down to chance"""
    x, y = np.asarray(x, float), np.asarray(y, float)
    if len(x) < 2 or len(y) < 2: return None
    a = np.concatenate([x, y]); k = len(x); d = abs(x.mean() - y.mean()); rng = np.random.default_rng(seed)
    P = rng.permuted(np.tile(a, (n, 1)), axis=1); g = np.abs(P[:, :k].mean(1) - P[:, k:].mean(1))
    return float((np.sum(g >= d - 1e-9) + 1) / (n + 1))


def chance(p):
    """a probability in words a reader can feel: 'about 1 time in 8'"""
    if p >= .5: return "more often than not" if p > .55 else "about half the time"
    if p >= .28: return "about 1 time in 3"
    n = round(1 / p); n = n if n <= 20 else int(round(n / 5) * 5) if n < 100 else int(round(n / 50) * 50) if n < 1000 else None
    return f"about 1 time in {n}" if n else "less than 1 time in 1,000"
