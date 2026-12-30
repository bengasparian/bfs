"""The BFS power model, exactly as tested in research/bt_power.py:

  win chance P(home) = 1 / (1 + exp(-(a*X + b*Xe/25 + c . situation + d*home)))
    home = 1 when the home team really is at home, 0 at a neutral site: there the two teams are treated the same, so
           swapping which one is listed first gives exactly the opposite chance (research/bt_neutral.py)
    X  = BFS ridge rating gap (sports/ratings.py) + its home edge (zero at neutral sites)
    Xe = Elo gap (FiveThirtyEight-style, margin-of-victory multiplier, preseason reversion) + Elo's home edge
    situation = rest: back-to-backs and days of rest (NBA, NHL, MLB, college hoops); rest-day difference (football)
  a, b, c, d are a logistic regression fit on the training seasons only; the test seasons scored it.
  College only (research/bt_college.py): the home edge starts larger and shrinks, d + d2/(n+3), n = the fewer of the two
  teams' games so far (early home games are mostly scheduled mismatches); games against schools outside Division I are left
  out of the basketball ratings, and get the share of those games Division I teams have won instead of a rating-based chance.

  BFS Power (the number in the rankings) puts both ratings on one scale, in points (goals, runs) better than an average
  team on a neutral field: Power = (a*R + b*(Elo - 1500)/25 + k*A) / s, centred on this season's teams, where s is the slope
  of the ridge rating alone (so a point of Power is worth what a point of rating is) and A is a third rating where tests
  showed it helps (NHL: shots on goal; NFL: the betting market's closing spreads; k = 0 elsewhere). Then
  P(home) = 1 / (1 + exp(-(s * (Power_home - Power_away + home edge) + c . situation))), the same number: the home edge is
  the ratings' own home edges plus d/s, and it is zero at a neutral site.

  NBA, WNBA, men's college basketball and MLB also use a roster rating (sports/strength.py, tested in research/bt_roster.py):
  a game's chance adds r * (roster gap) and, where known, who is out that night or which pitchers start. In the rankings
  themselves it counts only where that made them better at saying who wins the rest of the season (WNBA and MLB).

  A game with a betting line uses the line too (prob_line, research/lines_bt.py, tested over the last ten seasons).
"""
import os, json, math
import numpy as np
from .ratings import fit

HERE = os.path.dirname(os.path.abspath(__file__))
PARAMS = json.load(open(os.path.join(HERE, "params.json")))


def situ_row(sport, rest_h, rest_a):
    """the situation features for one game (rest in days, capped as in the backtest)"""
    if sport in ("nfl", "ncaaf"):
        return [(min(max(rest_h, 4), 14) - min(max(rest_a, 4), 14)) / 7.0]
    b2b = lambda r: 1.0 if r < 1.6 else 0.0
    return [b2b(rest_a) - b2b(rest_h), min(max(rest_h, 0), 4) - min(max(rest_a, 0), 4)]


def add_rest(g):
    """days since each team's previous game (capped at 30), for every row in time order (completed and upcoming)"""
    g = g.sort_values("t", kind="mergesort").reset_index(drop=True)
    last = {}; rh = []; ra = []
    for h, a, t in zip(g.home, g.away, g.t):
        rh.append(min(t - last.get(h, t - 30), 30)); ra.append(min(t - last.get(a, t - 30), 30)); last[h] = t; last[a] = t
    g["rest_h"] = rh; g["rest_a"] = ra
    return g


def elo(g, K, home, revert, mov):
    """Elo through completed games in time order. Returns (pre-game gap per row incl. home edge, final ratings,
    history {team: [(t, rating after the game)]}, the season each team last played)"""
    R = {}; last_s = {}; X = np.zeros(len(g)); H = {}
    for i, (s, h, a, m, neu, t) in enumerate(zip(g.season, g.home, g.away, g.margin, g.neutral, g.t)):
        for tm in (h, a):
            if tm not in R: R[tm] = 1500.0
            if last_s.get(tm, s) != s: R[tm] = 1500 + (R[tm] - 1500) * (1 - revert)
            last_s[tm] = s
        d = R[h] - R[a] + (0 if neu else home); X[i] = d
        e = 1 / (1 + 10 ** (-d / 400)); res = 1.0 if m > 0 else 0.0 if m < 0 else 0.5
        mult = math.log(abs(m) + 1) * (2.2 / (abs(d) * .001 + 2.2)) if mov else 1.0
        R[h] += K * mult * (res - e); R[a] -= K * mult * (res - e)
        H.setdefault(h, []).append((t, R[h])); H.setdefault(a, []).append((t, R[a]))
    return X, R, H, last_s


def elo_now(R, last_s, season, revert):
    """ratings for the current season (a team that has not played yet this season gets the preseason reversion)"""
    return {t: (r if last_s.get(t) == season else 1500 + (r - 1500) * (1 - revert)) for t, r in R.items()}


def elo_at(H, t_cut, season_start, revert):
    """each team's Elo just before time t_cut (reverted if it has not played since the season started)"""
    out = {}
    for tm, hist in H.items():
        prev = [r for (t, r) in hist if t < t_cut]
        if not prev: continue
        r = prev[-1]
        played = any(season_start <= t < t_cut for (t, _) in hist)
        out[tm] = r if played else 1500 + (r - 1500) * (1 - revert)
    return out


def bend(z, b):
    """college basketball: favorites up to 80% have won less often than the formula says, taking 2022-2026 together (research/bt_bend.py,
    which also says how strong the evidence is). b = [k1, k3, top]: z -> k1 z + k3 z^3; past `top` (a 95% favorite) the shift stops growing,
    a limit set by hand to be careful."""
    if not b: return z
    k1, k3, top = b; x = max(-top, min(top, z))
    return z + (k1 - 1) * x + k3 * x ** 3


class Model:
    """the fitted model for one sport. BFS Power is in points-equivalents: (a*R + b*(Elo-1500)/25) / s, where s is the slope
    of the ridge ratings alone, so 1 point of Power moves the odds as much as 1 point of rating would on its own."""
    def __init__(self, sport, roster=True):
        self.sport = sport; P = PARAMS[sport]; self.ro = P.get("roster") if roster else None
        self.p = P["bfs"]; self.e = P["elo"]; c = P["coef"]
        # a third rating, where testing showed it adds accuracy (research/nhl_shots.py, research/nfl_market.py):
        #   NHL: a shot rating (the same ridge regression on shots-on-goal margins), NFL: a market rating (on earlier
        #   games' closing point spreads). Its weight k comes from the same logistic fit as a, b, c, d.
        self.aux = None; self.aux_kind = None; self.k = 0.0; self.lines = P.get("lines")
        if sport == "nhl" and P.get("shots"): self.aux, self.aux_kind, c = P["shots"]["rating"], "shots", P["shots"]["coef"]
        if sport == "nhl" and self.ro and self.aux: c = [*self.ro["coef"][:4], self.ro["xs"], self.ro["coef"][5]]      # with who is on the team (research/bt_lineup.py)
        self.lw = 1.0 if sport == "nhl" and self.ro and self.ro["rank"] else 0.0
        if sport == "nfl" and P.get("market"): self.aux, self.aux_kind, c = P["market"]["rating"], "market", P["market"]["with_rating"]
        elif sport != "nhl" and self.ro and self.ro["rank"]: self.aux_kind, c = "roster", self.ro["coef"]
        if self.aux_kind: self.a, self.b = c[0], c[1]; self.c = c[2:-2]; self.k = c[-2]; self.d = c[-1]
        else: self.a, self.b = c[0], c[1]; self.c = c[2:-1]; self.d = c[-1]
        self.s = float(self.p["scale"]); self.d2 = float(P.get("home_early", 0.0)); self.minor = P.get("minor_win"); self.bend = P.get("bend"); self.fall = P.get("fall")

    def power(self, R, E, teams, A=None, L=None):
        """BFS Power for `teams` (not yet centred); A = the third rating (shots or market), when the sport has one; L = the roster rating next to it (hockey)"""
        A = A or {}; L = L if self.lw and L is not None else {}
        return {t: (self.a * R.get(t, 0.0) + self.b * (E.get(t, 1500.0) - 1500.0) / 25.0 + self.k * A.get(t, 0.0) + self.lw * L.get(t, 0.0)) / self.s for t in teams}

    def early(self, n):
        """the extra home edge early in a college season, on the logit scale (n = the fewer of the two teams' games so far)"""
        return self.d2 / (max(n, 0) + 3.0) if self.d2 else 0.0

    def home_edge(self, hfa_ridge, hfa_aux=0.0, n=0):
        """the whole home edge on the Power scale (points a neutral site takes away) after n games"""
        return (self.a * hfa_ridge + self.b * self.e["home"] / 25.0 + self.k * hfa_aux + self.d + self.early(n)) / self.s

    def aux_ratings(self, ga, teams, asof, season):
        """the third rating as of `asof` (ratings, its home edge); nothing when the sport has none or there is no data"""
        if not self.aux or ga is None or not len(ga): return {}, 0.0
        return fit(ga, teams, asof, self.aux, season=season)

    def prob(self, P_h, P_a, hfa_power, neutral, rest_h, rest_a):
        z = self.s * (P_h - P_a + (0.0 if neutral else hfa_power)) + float(np.dot(self.c, situ_row(self.sport, rest_h, rest_a)))
        return 1.0 / (1.0 + math.exp(-bend(z, self.bend)))

    def prob_raw(self, X, Xe, rest_h, rest_a, Xa=0.0, neutral=False, n=0):
        """from the separate gaps, each with its own home edge (walk-forward checks)"""
        z = self.a * X + self.b * Xe / 25.0 + self.k * Xa + float(np.dot(self.c, situ_row(self.sport, rest_h, rest_a))) + (0.0 if neutral else self.d + self.early(n))
        return 1.0 / (1.0 + math.exp(-bend(z, self.bend)))

    def prob_roster(self, X, Xe, rest_h, rest_a, A, D=0.0, neutral=False, n=0, Xs=0.0):
        """with the roster gap A and tonight's part D (regulars out, or the starting pitchers); Xs = the gap in shots (hockey) or in the market rating (football)"""
        c = self.ro["coef"]
        z = c[0] * X + c[1] * Xe / 25.0 + self.ro.get("xs", 0.0) * Xs + sum(a * b for a, b in zip(c[2:4], situ_row(self.sport, rest_h, rest_a))) + c[4] * A + self.ro.get("out", 0.0) * D + (0.0 if neutral else c[5] + self.ro.get("home_early", 0.0) / (max(n, 0) + 3.0))
        return 1.0 / (1.0 + math.exp(-bend(z, self.bend)))

    def curve(self, p, month, line=False):
        """college basketball: middling favorites win a little less often than the formulas say and heavy ones a little more, most of all in
        November and December, before the leagues' own games start. One more curve on the odds puts that right (research/bt_early.py). The
        formula without a line has its own for the whole season (bend) and only needs this one before the new year."""
        c = (self.lines or {}).get("curve") if line else self.fall
        w = c and c.get("fall" if month in (11, 12) else "rest")
        if not w or p is None: return p
        p = min(max(p, 1e-6), 1 - 1e-6); z = math.log(p / (1 - p))
        return 1.0 / (1.0 + math.exp(-z * (1 + w[0] + w[1] * min(abs(z), 5.0))))

    def prob_line(self, S, X=0.0, Xe=0.0, rest_h=0.0, rest_a=0.0, Xs=0.0, A=0.0, D=0.0, neutral=False, n=0):
        """a game with a betting line (S: + = the home team is favored; points, or the fair chance on the logit scale for hockey and baseball).
        research/lines_bt.py: over the last ten seasons this beat BFS's ratings alone in every sport; which of BFS's own parts stay in differs by
        sport, and where none of them added anything to the line (NFL, WNBA, MLB) the line stands alone. A = the roster gap, D = tonight's part."""
        s = situ_row(self.sport, rest_h, rest_a); h = 0.0 if neutral else 1.0
        F = {"S": S, "X": X, "Xe": Xe / 25.0, "s1": s[0], "s2": s[1] if len(s) > 1 else 0.0, "Xs": Xs, "a": A, "d": D, "home1": h, "early": h / (max(n, 0) + 3.0)}
        return 1.0 / (1.0 + math.exp(-sum(w * F[k] for k, w in self.lines["w"].items())))

    def strong(self, p, line):
        """a Strong Pick: a win chance from which BFS's picks were right at least 75% of the time over past seasons"""
        q = self.lines and self.lines["strong" if line else "strong_no"]
        return bool(q and p is not None and max(p, 1 - p) >= q["at"] - 1e-9)

    def ratings(self, g, teams, asof, season):
        return fit(g, teams, asof, self.p, season=season)


def off_def(g, teams, asof, season, half, carry, lam=3.0):
    """offense and defense ratings (points scored / allowed per game vs an average team, home edge removed), with the same
    recency weighting: score_home = mu + off_h - def_a + h/2, score_away = mu + off_a - def_h - h/2 (ridge)"""
    g = g[(g.t < asof) & (g.season >= season - 1)]
    if not len(g) or "hs" not in g: return {}, {}
    idx = {t: i for i, t in enumerate(teams)}; n = len(teams)
    w0 = 0.5 ** ((asof - g.t.to_numpy(float)) / half) * np.where(g.season.to_numpy() < season, carry, 1.0)
    rows = []; ys = []; ws = []
    for (h, a, hs, as_, neu), w in zip(zip(g.home, g.away, g.hs, g.as_, g.neutral), w0):
        if h not in idx or a not in idx or hs is None or as_ is None or (isinstance(hs, float) and math.isnan(hs)): continue
        hh = 0.0 if neu else 0.5
        rows.append((idx[h], idx[a], hh)); ys.append(hs); ws.append(w)
        rows.append((idx[a], idx[h], -hh)); ys.append(as_); ws.append(w)
    if not rows: return {}, {}
    ys = np.array(ys, float); ws = np.array(ws, float)
    # unknowns: off (n), def (n), mu, home
    A = np.zeros((2 * n + 2, 2 * n + 2)); b = np.zeros(2 * n + 2)
    for (o, dd, hh), y, w in zip(rows, ys, ws):
        x = {o: 1.0, n + dd: -1.0, 2 * n: 1.0, 2 * n + 1: hh}
        for i, vi in x.items():
            b[i] += w * vi * y
            for j, vj in x.items(): A[i, j] += w * vi * vj
    for i in range(2 * n): A[i, i] += lam
    A[2 * n + 1, 2 * n + 1] += 1e-3
    s = np.linalg.solve(A, b)
    off = s[:n] - s[:n].mean(); de = s[n:2 * n] - s[n:2 * n].mean()
    return {t: float(off[i]) for t, i in idx.items()}, {t: float(de[i]) for t, i in idx.items()}
